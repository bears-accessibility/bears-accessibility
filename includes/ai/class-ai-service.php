<?php
/**
 * BEARS AI service: thin, defensive wrapper around the WordPress 7.0 AI Client
 * (wp_ai_client_prompt), configured through WordPress Connectors.
 *
 * Responsibilities:
 *  - explicit request timeouts (core default is 30 s -> "cURL error 28")
 *  - model failover on overload / rate limit / timeout (503, 429, 504)
 *  - structured JSON output (JSON schema) + tolerant decoding
 *  - result cache (transients), so unchanged content is never sent twice
 *
 * Retrying with backoff is done on the client (JS) side, so a single PHP
 * request never waits for several provider timeouts in a row.
 *
 * @package Bears\Accessibility
 */

namespace Bears\Accessibility\AI;

use WP_Error;

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

final class Service {

	/** @var array [ target language, UI language ] of the current request. */
	private $languages = array( '', 'English' );

	/** Fields whose text is inserted into the page (content language). */
	const CONTENT_FIELDS = array( 'suggestion', 'alt', 'long_description', 'caption' );

	/** @var string "provider / model" that answered the last request. */
	private $last_model = '';

	const OPTION = 'bears_accessibility_ai';

	/**
	 * Is the WordPress AI Client present (WordPress 7.0+)?
	 */
	public static function is_client_present(): bool {
		return function_exists( 'wp_ai_client_prompt' );
	}

	/**
	 * Effective settings. Stored in the `bears_accessibility_ai` option,
	 * overridable with the `bears_accessibility_ai_settings` filter.
	 *
	 * Models are tried in order. Each entry is either a model ID string or a
	 * [ provider_id, model_id ] pair, e.g. [ 'google', 'gemini-3.6-flash' ].
	 * An empty list lets WordPress pick a suitable connected model.
	 */
	public static function settings(): array {
		$defaults = array(
			'enabled'          => true,
			'mode'             => 'auto', // auto | custom
			'text_models'      => array(), // ordered "provider::model" keys (custom mode)
			'vision_models'    => array(),
			'fallback_to_auto' => true, // custom mode: try automatic selection when all fail
			'thorough_language' => false, // language check sends every paragraph (evaluation)
			'auto_check_on_save' => false, // run the AI meaning check when a post is saved
			'timeout_text'     => 45,
			'timeout_vision'   => 75,
			'cache_ttl'        => DAY_IN_SECONDS,
			'max_items'        => 80,
		);
		$stored   = get_option( self::OPTION, array() );
		$settings = wp_parse_args( is_array( $stored ) ? $stored : array(), $defaults );

		/**
		 * Filters BEARS AI settings.
		 *
		 * @param array $settings Settings array.
		 */
		return (array) apply_filters( 'bears_accessibility_ai_settings', $settings );
	}

	public static function is_enabled(): bool {
		return self::is_client_present() && ! empty( self::settings()['enabled'] );
	}

	/** At least one provider has credentials in Settings → Connectors (no network call). */
	public static function has_configured_provider(): bool {
		if ( ! class_exists( '\\WordPress\\AiClient\\AiClient' ) ) {
			return false;
		}
		try {
			$registry = \WordPress\AiClient\AiClient::defaultRegistry();
			foreach ( $registry->getRegisteredProviderIds() as $provider_id ) {
				if ( $registry->isProviderConfigured( $provider_id ) ) {
					return true;
				}
			}
		} catch ( \Throwable $e ) {
			return false;
		}
		return false;
	}

	/**
	 * Why AI is not available in the editor: '' (available), 'no_client'
	 * (WordPress < 7.0), 'off' (disabled in Settings → BEARS), 'no_provider'.
	 */
	public static function unavailable_reason(): string {
		if ( ! self::is_client_present() ) {
			return 'no_client';
		}
		if ( empty( self::settings()['enabled'] ) ) {
			return 'off';
		}
		return self::has_configured_provider() ? '' : 'no_provider';
	}

	/**
	 * Runs one task and returns the decoded, validated JSON result.
	 *
	 * @param Task  $task  Task definition.
	 * @param array $input Sanitized task input.
	 * @return array|WP_Error
	 */
	public function run( Task $task, array $input ) {
		if ( ! self::is_enabled() ) {
			return new WP_Error( 'bears_ai_unavailable', __( 'AI features need WordPress 7.0+ with a configured AI connector.', 'bears-accessibility' ), array( 'status' => 501 ) );
		}

		$prepared = $task->prepare( $input );
		if ( is_wp_error( $prepared ) ) {
			return $prepared;
		}
		// $prepared: [ 'prompt' => string, 'files' => string[] (data URIs) ].

		$settings = self::settings();
		$attempts = $task->is_audio() ? self::audio_attempts() : self::model_attempts( $task->is_vision(), $settings );
		if ( ! $attempts ) {
			return new WP_Error(
				'bears_ai_no_audio_model',
				__( 'None of the connected AI models can listen to audio.', 'bears-accessibility' ),
				array(
					'status'         => 501,
					'no_audio_model' => true,
				)
			);
		}
		$cache_key = 'bears_ai_' . md5(
			wp_json_encode(
				array( $task->id(), $task->version(), 'schema-rev-3', Task::language_names( $input ), $prepared['prompt'], array_map( 'md5', $prepared['files'] ), $attempts, ! empty( $input['escalate'] ) )
			)
		);

		// "Check again" asks for a new answer: skip the stored one (the new
		// answer replaces it below).
		$cached = empty( $input['fresh'] ) ? get_transient( $cache_key ) : false;
		if ( is_array( $cached ) ) {
			$cached['_cached'] = true;
			return $cached;
		}

		$timeout = (float) ( $task->is_vision() ? $settings['timeout_vision'] : $settings['timeout_text'] );
		if ( $task->is_audio() ) {
			$timeout = max( (float) $settings['timeout_vision'], 180.0 ); // listening takes about as long as the recording
		}
		$this->languages = Task::language_names( $input );

		$last_error = null;
		$tried      = array();
		// Models resting after a quota error (e.g. free tier daily limit) are tried last.
		usort(
			$attempts,
			static function ( $a, $b ) {
				return (int) self::in_cooldown( $a ) <=> (int) self::in_cooldown( $b );
			}
		);

		// After repeated invalid answers the editor's client asks for another
		// model: start with the next one in the configured order.
		if ( ! empty( $input['escalate'] ) && count( $attempts ) > 1 ) {
			$attempts[] = array_shift( $attempts );
		}

		for ( $i = 0; $i < count( $attempts ) && $i < 6; $i++ ) {
			$preferences = $attempts[ $i ];
			$tried[]     = wp_json_encode( $preferences );
			$raw         = $this->generate( $task, $prepared, $preferences, $timeout );

			if ( is_wp_error( $raw ) ) {
				$last_error = $raw;
				self::maybe_start_cooldown( $preferences, $raw );

				if ( self::is_model_unavailable( $raw ) ) {
					// Providers usually name the successor ("… use models/xyz").
					$replacement = self::replacement_model( $raw );
					// Try the named successor next, but only REMEMBER it if it really answers
					// (it may not be available for this account, e.g. on a free tier).
					if ( $replacement && ! in_array( wp_json_encode( array( $replacement ) ), $tried, true ) ) {
						array_splice( $attempts, $i + 1, 0, array( array( $replacement ) ) );
					}
					continue;
				}
				if ( self::is_retryable( $raw ) || self::is_account_problem( $raw ) ) {
					continue; // Fail over to the next model / provider.
				}
				break;
			}

			$decoded = self::decode_json( $raw );
			if ( null === $decoded ) {
				$last_error = new WP_Error( 'bears_ai_bad_json', __( 'The AI response could not be processed.', 'bears-accessibility' ), array( 'status' => 502, 'retryable' => true ) );
				continue;
			}

			$validated = $task->validate( $decoded, $input );
			if ( is_wp_error( $validated ) ) {
				$last_error = $validated;
				continue;
			}

			$validated['_model'] = $this->last_model ?: 'unknown';
			$validated['_lang']  = $this->languages[0]; // diagnostic: target language actually requested
			if ( ! $task->is_audio() && false !== strpos( $this->last_model, ' / ' ) ) {
				// Remember what works, so the next request starts with it.
				self::remember_replacement( $task->is_vision(), explode( ' / ', $this->last_model, 2 ) );
			}
			set_transient( $cache_key, $validated, (int) $settings['cache_ttl'] );
			return $validated;
		}

		return self::normalize_error( $last_error, array_map( array( __CLASS__, 'attempt_label' ), $tried ) );
	}

	/**
	 * Ordered model attempts. Each attempt is a list of model preferences
	 * passed to using_model_preference() (empty list = WordPress chooses).
	 *
	 * custom mode: the admin's ordered list (Settings → BEARS), then – if
	 *              enabled – the automatic chain below.
	 * auto mode:   1. successor learned from a "model retired" error,
	 *              2. preferred models of the WordPress AI plugin (the same list
	 *                 the Media Library "Generate Alt Text" button uses),
	 *              3. WordPress default selection.
	 */
	public static function model_attempts( bool $vision, ?array $settings = null ): array {
		$settings   = $settings ?? self::settings();
		$attempts   = array();
		$configured = 'custom' === ( $settings['mode'] ?? 'auto' )
			? (array) ( $vision ? $settings['vision_models'] : $settings['text_models'] )
			: array();

		foreach ( $configured as $model ) {
			$preference = self::to_preference( $model );
			if ( $preference ) {
				$attempts[] = array( $preference );
			}
		}

		if ( ! $attempts || ! empty( $settings['fallback_to_auto'] ) ) {
			$learned = get_option( 'bears_accessibility_ai_learned_models', array() );
			$learned = is_array( $learned ) ? $learned : array();

			// 1. the model that last answered for this kind of request
			$kinds = $vision ? array( 'vision' ) : array( 'text', 'vision' ); // an image-capable model can also do text
			foreach ( $kinds as $kind ) {
				$preference = self::to_preference( $learned[ $kind ] ?? '' );
				if ( $preference ) {
					$attempts[] = array( $preference );
				}
			}
			// 2. the WordPress AI plugin's preferred lists (same as the Media Library)
			foreach ( $vision ? array( true ) : array( false, true ) as $plugin_vision ) {
				$plugin_models = self::ai_plugin_models( $plugin_vision );
				if ( $plugin_models ) {
					$attempts[] = $plugin_models;
				}
			}
			// 3. WordPress default selection
			$attempts[] = array();
		}

		// Drop duplicates, keep order.
		$unique = array();
		foreach ( $attempts as $attempt ) {
			$unique[ wp_json_encode( $attempt ) ] = $attempt;
		}
		return array_values( $unique );
	}

	/**
	 * Attempts for an audio task: only models that accept audio, one per
	 * attempt (at most 3), the admin's configured models first. Empty when
	 * no connected model can listen.
	 */
	public static function audio_attempts(): array {
		// Speech output, live/realtime and image models do not answer a normal text request.
		$audio = array_values(
			array_filter(
				(array) Model_Catalog::audio_models(),
				static function ( $m ) {
					return ! preg_match( '/tts|live|realtime|image|embedding/i', $m[1] );
				}
			)
		);
		if ( ! $audio ) {
			return array();
		}
		$settings  = self::settings();
		$preferred = array_map(
			array( __CLASS__, 'to_preference' ),
			'custom' === ( $settings['mode'] ?? 'auto' ) ? array_merge( (array) $settings['vision_models'], (array) $settings['text_models'] ) : array()
		);
		usort(
			$audio,
			static function ( $a, $b ) use ( $preferred ) {
				$rank = static function ( $m ) use ( $preferred ) {
					$i = array_search( $m, $preferred, true );
					// Prefer configured models, then fast general models ("flash", "mini").
					return false !== $i ? $i : 100 + ( preg_match( '/flash|mini/i', $m[1] ) ? 0 : 1 );
				};
				return $rank( $a ) <=> $rank( $b );
			}
		);
		return array_map(
			static function ( $m ) {
				return array( $m );
			},
			array_slice( $audio, 0, 3 )
		);
	}

	/** Preferred models of the WordPress AI plugin, if it is active. */
	public static function ai_plugin_models( bool $vision ): array {
		$function = $vision ? 'WordPress\\AI\\get_preferred_vision_models' : 'WordPress\\AI\\get_preferred_models_for_text_generation';
		if ( function_exists( $function ) ) {
			$models = call_user_func( $function );
			if ( is_array( $models ) ) {
				return array_values( $models );
			}
		}
		return array();
	}

	/** "provider::model" -> [ provider, model ]; arrays and plain IDs pass through. */
	public static function to_preference( $model ) {
		if ( is_array( $model ) && 2 === count( $model ) ) {
			return array_values( $model );
		}
		if ( ! is_string( $model ) || '' === $model ) {
			return null;
		}
		return false !== strpos( $model, '::' ) ? explode( '::', $model, 2 ) : $model;
	}

	/**
	 * Minimal live test of one attempt (used by the settings page).
	 *
	 * @return array{ok:bool, ms:int, message:string}
	 */
	public function probe( array $preferences, bool $vision ): array {
		$task     = new Probe_Task( $vision );
		$prepared = $task->prepare( array() );
		$started  = microtime( true );
		$raw      = $this->generate( $task, $prepared, $preferences, 30.0 );
		$ms       = (int) round( ( microtime( true ) - $started ) * 1000 );

		if ( is_wp_error( $raw ) ) {
			return array( 'ok' => false, 'ms' => $ms, 'message' => $raw->get_error_message() );
		}
		return array( 'ok' => true, 'ms' => $ms, 'message' => mb_substr( trim( $raw ), 0, 80 ), 'used' => $this->last_model );
	}

	/**
	 * Quota exhausted ("429 … Please retry in 19h16m45s"): put this model aside
	 * for that long (max 24 h), so every later request does not hit it first.
	 */
	private static function maybe_start_cooldown( array $preferences, WP_Error $error ): void {
		if ( ! $preferences ) {
			return;
		}
		$message = $error->get_error_message();
		if ( false === stripos( $message, '429' ) && false === stripos( $message, 'quota' ) ) {
			return;
		}
		$seconds = 60;
		if ( preg_match( '/retry in\s+(?:(\d+)h)?\s*(?:(\d+)m)?\s*(?:([\d.]+)s)?/i', $message, $m ) ) {
			$seconds = (int) ( $m[1] ?? 0 ) * 3600 + (int) ( $m[2] ?? 0 ) * 60 + (int) ceil( (float) ( $m[3] ?? 0 ) );
		} elseif ( false !== stripos( $message, 'per day' ) ) {
			$seconds = 6 * HOUR_IN_SECONDS;
		}
		set_transient( 'bears_ai_cooldown_' . md5( wp_json_encode( $preferences ) ), time() + $seconds, max( 60, min( DAY_IN_SECONDS, $seconds ) ) );
	}

	public static function in_cooldown( array $preferences ): bool {
		return $preferences && false !== get_transient( 'bears_ai_cooldown_' . md5( wp_json_encode( $preferences ) ) );
	}

	/** Successor named in a "model retired" message, or ''. Used by the settings Test. */
	public static function successor_from_message( string $message ): string {
		return self::replacement_model( new WP_Error( 'x', $message ) );
	}

	/** Remember a model that answered (settings Test), so requests start with it. */
	public static function remember_model( bool $vision, $model ): void {
		self::remember_replacement( $vision, $model );
	}

	/** "… Please update your code to use models/gemini-x …" -> "gemini-x". */
	private static function replacement_model( WP_Error $error ): string {
		if ( preg_match( '#\buse\s+(?:models/)?([a-z0-9][a-z0-9._\-]*[a-z0-9])#i', $error->get_error_message(), $m ) ) {
			return strtolower( $m[1] );
		}
		return '';
	}

	/** @param string|array $model Model ID or [ provider, model ]. */
	private static function remember_replacement( bool $vision, $model ): void {
		$learned = get_option( 'bears_accessibility_ai_learned_models', array() );
		$learned = is_array( $learned ) ? $learned : array();
		$learned[ $vision ? 'vision' : 'text' ] = $model;
		update_option( 'bears_accessibility_ai_learned_models', $learned, false );
	}

	/**
	 * Single provider call.
	 *
	 * @return string|WP_Error Raw model text.
	 */
	private function generate( Task $task, array $prepared, array $preferences, float $timeout ) {
		// Reasoning models (e.g. newer GPT models) reject 'temperature': remembered per model.
		$model_key             = md5( (string) wp_json_encode( $preferences ) );
		$no_temperature        = (array) get_option( 'bears_accessibility_no_temperature', array() );
		$this->use_temperature = empty( $no_temperature[ $model_key ] );

		$raw = $this->generate_once( $task, $prepared, $preferences, $timeout, true );

		if ( is_wp_error( $raw ) && $this->use_temperature && self::is_temperature_error( $raw ) ) {
			$this->use_temperature        = false;
			$no_temperature[ $model_key ] = 1;
			update_option( 'bears_accessibility_no_temperature', $no_temperature, false );
			$raw = $this->generate_once( $task, $prepared, $preferences, $timeout, true );
		}

		// A provider rejected the structured-output schema: ask for JSON in the prompt
		// instead (decode_json() tolerates fences and surrounding text).
		if ( is_wp_error( $raw ) && $task->schema() && self::is_schema_error( $raw ) ) {
			$raw = $this->generate_once( $task, $prepared, $preferences, $timeout, false );
		}

		// The client answered with ANOTHER model of the provider. It does this
		// silently when the chosen model does not declare support for an option
		// of the request (typically 'temperature' on reasoning models). Ask once
		// more without temperature, and remember it for this model.
		if ( ! is_wp_error( $raw ) && $this->use_temperature && ! $this->answered_by_preferred( $preferences ) ) {
			$this->use_temperature = false;
			$retry                 = $this->generate_once( $task, $prepared, $preferences, $timeout, true );
			if ( ! is_wp_error( $retry ) && $this->answered_by_preferred( $preferences ) ) {
				$no_temperature[ $model_key ] = 1;
				update_option( 'bears_accessibility_no_temperature', $no_temperature, false );
				$raw = $retry;
			}
		}
		return $raw;
	}

	/** True unless exactly one model was asked for and a different one answered. */
	private function answered_by_preferred( array $preferences ): bool {
		if ( 1 !== count( $preferences ) || '' === $this->last_model ) {
			return true;
		}
		$wanted = is_array( $preferences[0] ) ? (string) $preferences[0][1] : (string) $preferences[0];
		$answered = strtolower( trim( (string) substr( strrchr( ' / ' . $this->last_model, '/' ), 1 ) ) );
		return '' === $wanted || strtolower( $wanted ) === $answered;
	}

	/** Whether to send 'temperature' in the current request. */
	private $use_temperature = true;

	public static function is_temperature_error( WP_Error $error ): bool {
		$haystack = strtolower( $error->get_error_message() );
		return false !== strpos( $haystack, 'temperature' )
			&& ( false !== strpos( $haystack, 'unsupported' ) || false !== strpos( $haystack, 'not supported' ) || false !== strpos( $haystack, 'does not support' ) );
	}

	/**
	 * Highest-priority language rule, placed at the very top of the system
	 * instruction (models weigh it more than the user prompt).
	 */
	private function language_preamble(): string {
		list( $target, $ui ) = $this->languages;
		if ( '' === $target ) {
			return '';
		}
		$rule = "OUTPUT LANGUAGE – HIGHEST PRIORITY RULE:\n"
			. "Every text that will be inserted into the web page (fields: " . implode( ', ', self::CONTENT_FIELDS ) . ") MUST be written in {$target}, the language of the page content. ";
		if ( 0 !== strcasecmp( $target, $ui ) ) {
			$rule .= "Do NOT use {$ui} for these fields. Only the \"reason\" field is written in {$ui}, because only the editor reads it. ";
		}
		return $rule . "Translate nothing from the page content into another language.\n\n";
	}

	public static function is_schema_error( WP_Error $error ): bool {
		$haystack = strtolower( $error->get_error_message() );
		foreach ( array( 'schema', 'response_format', 'additionalproperties', 'responsemimetype', 'invalid json payload', 'structured output' ) as $needle ) {
			if ( false !== strpos( $haystack, $needle ) ) {
				return true;
			}
		}
		return false;
	}

	/**
	 * Strict JSON schema accepted by every provider's structured output
	 * (OpenAI strict mode: every object has additionalProperties=false and
	 * lists ALL of its properties as required; Gemini accepts the same).
	 */
	public static function strict_schema( array $schema, array $languages = array() ): array {
		if ( ( $schema['type'] ?? '' ) === 'object' && isset( $schema['properties'] ) ) {
			foreach ( $schema['properties'] as $key => $property ) {
				$property = self::strict_schema( (array) $property, $languages );
				// Field-level language instruction: structured-output models follow
				// field descriptions more reliably than a line in the prompt.
				if ( 'string' === ( $property['type'] ?? '' ) && ! empty( $languages[0] ) && in_array( $key, self::CONTENT_FIELDS, true ) ) {
					$property['description'] = "Write in {$languages[0]}. This text is inserted into the web page.";
				} elseif ( 'reason' === $key && ! empty( $languages[1] ) ) {
					$property['description'] = "Write in {$languages[1]}. Shown only to the editor.";
				}
				$schema['properties'][ $key ] = $property;
			}
			$schema['required']             = array_keys( $schema['properties'] );
			$schema['additionalProperties'] = false;
		}
		if ( ( $schema['type'] ?? '' ) === 'array' && isset( $schema['items'] ) ) {
			$schema['items'] = self::strict_schema( (array) $schema['items'], $languages );
		}
		return $schema;
	}

	private function generate_once( Task $task, array $prepared, array $preferences, float $timeout, bool $use_schema ) {
		$schema = $task->schema();
		$prompt = $prepared['prompt'];
		if ( $schema && ! $use_schema ) {
			$prompt .= "\n\nRespond with JSON only, matching this JSON schema:\n" . wp_json_encode( self::strict_schema( $schema, $this->languages ) );
		}

		try {
			$builder = wp_ai_client_prompt( $prompt )
				->using_system_instruction( $this->language_preamble() . $task->system_instruction() );
			if ( $this->use_temperature ) {
				$builder = $builder->using_temperature( 0.2 );
			}

			foreach ( $prepared['files'] as $file ) {
				$builder = $builder->with_file( $file );
			}

			// Explicit timeout (the 30 s core default causes cURL error 28 on vision calls).
			if ( class_exists( '\WordPress\AiClient\Providers\Http\DTO\RequestOptions' ) ) {
				$options = new \WordPress\AiClient\Providers\Http\DTO\RequestOptions();
				$options->setTimeout( $timeout );
				$builder = $builder->using_request_options( $options );
			}

			if ( $schema && $use_schema ) {
				$builder = $builder->as_json_response( self::strict_schema( $schema, $this->languages ) );
			}

			if ( $preferences ) {
				$builder = $builder->using_model_preference( ...$preferences );
				// All preferred models are from one provider: stay with that provider.
				// Otherwise the client silently answers with another provider's
				// default model, and errors from that model look like ours.
				// BEARS' own attempt list does the failover instead.
				$providers = array_unique(
					array_map(
						static function ( $p ) {
							return is_array( $p ) ? (string) $p[0] : '';
						},
						$preferences
					)
				);
				if ( 1 === count( $providers ) && '' !== reset( $providers ) ) {
					try {
						$builder = $builder->using_provider( reset( $providers ) );
					} catch ( \Throwable $e ) {
						unset( $e ); // Older client without provider selection: keep the preference only.
					}
				}
			}

			if ( method_exists( $builder, 'is_supported_for_text_generation' ) && ! $builder->is_supported_for_text_generation() ) {
				return new WP_Error( 'bears_ai_no_model', __( 'No connected AI model supports this request. Check Settings → Connectors.', 'bears-accessibility' ), array( 'status' => 501 ) );
			}

			// generate_text_result() also tells WHICH model answered: a preference
			// list is only a wish, the client skips models of unconnected providers.
			$result = $builder->generate_text_result();
		} catch ( \Throwable $e ) {
			return new WP_Error( 'bears_ai_exception', $e->getMessage() );
		}

		if ( is_wp_error( $result ) ) {
			return $result;
		}

		$this->last_model = '';
		if ( is_object( $result ) && method_exists( $result, 'getModelMetadata' ) ) {
			try {
				$this->last_model = $result->getProviderMetadata()->getId() . ' / ' . $result->getModelMetadata()->getId();
			} catch ( \Throwable $e ) {
				$this->last_model = '';
			}
		}

		if ( is_object( $result ) && method_exists( $result, 'toText' ) ) {
			return $result->toText();
		}
		return is_string( $result ) ? $result : (string) $result;
	}

	/**
	 * Overload, rate limit, timeout and transport errors are worth retrying.
	 */
	public static function is_retryable( WP_Error $error ): bool {
		if ( self::is_account_problem( $error ) ) {
			return false; // Waiting does not help; try another provider instead.
		}
		$data = $error->get_error_data();
		if ( is_array( $data ) && ! empty( $data['retryable'] ) ) {
			return true;
		}

		$haystack = strtolower( implode( ' ', $error->get_error_codes() ) . ' ' . implode( ' ', $error->get_error_messages() ) );
		$needles  = array( '503', '502', '504', '429', '500', 'unavailable', 'overloaded', 'high demand', 'resource_exhausted', 'rate limit', 'timed out', 'timeout', 'curl error 28', 'network error' );

		foreach ( $needles as $needle ) {
			if ( false !== strpos( $haystack, $needle ) ) {
				return true;
			}
		}
		return false;
	}

	/** No credits / quota / invalid key: fail over to another provider, never retry. */
	public static function is_account_problem( WP_Error $error ): bool {
		$haystack = strtolower( implode( ' ', $error->get_error_messages() ) );
		foreach ( array( 'insufficient_quota', 'no credits', 'add credits', 'billing', 'invalid api key', 'incorrect api key', 'api key not valid', 'permission denied', '401', '403' ) as $needle ) {
			if ( false !== strpos( $haystack, $needle ) ) {
				return true;
			}
		}
		return false;
	}

	/**
	 * The provider retired / renamed the model (e.g. Gemini: "404 … is no longer
	 * available to new users"). Not worth retrying, but worth failing over.
	 */
	public static function is_model_unavailable( WP_Error $error ): bool {
		$haystack = strtolower( implode( ' ', $error->get_error_messages() ) );
		foreach ( array( 'no longer available', 'not found (404)', 'model not found', 'is not found for api version', 'deprecated', 'has been shut down', 'is not supported for generatecontent' ) as $needle ) {
			if ( false !== strpos( $haystack, $needle ) ) {
				return true;
			}
		}
		return false;
	}

	/**
	 * Map provider errors to REST-friendly errors (status + retryable flag),
	 * so the editor can retry with backoff and show a precise message.
	 */
	/** Readable label of a tried attempt (JSON of the preference list). */
	private static function attempt_label( string $json ): string {
		$preferences = json_decode( $json, true );
		if ( ! $preferences ) {
			return 'WordPress default';
		}
		return implode(
			', ',
			array_map(
				static function ( $p ) {
					return is_array( $p ) ? implode( '/', $p ) : (string) $p;
				},
				$preferences
			)
		);
	}

	private static function normalize_error( $error, array $tried = array() ): WP_Error {
		if ( ! $error instanceof WP_Error ) {
			return new WP_Error( 'bears_ai_failed', __( 'AI request failed.', 'bears-accessibility' ), array( 'status' => 502, 'retryable' => true ) );
		}

		$message = strtolower( $error->get_error_message() );
		$status  = 502;
		if ( false !== strpos( $message, 'timed out' ) || false !== strpos( $message, 'curl error 28' ) ) {
			$status = 504;
		} elseif ( false !== strpos( $message, '429' ) || false !== strpos( $message, 'rate limit' ) || false !== strpos( $message, 'resource_exhausted' ) ) {
			$status = 429;
		} elseif ( false !== strpos( $message, '503' ) || false !== strpos( $message, 'high demand' ) || false !== strpos( $message, 'unavailable' ) ) {
			$status = 503;
		}

		$data = $error->get_error_data();
		if ( is_array( $data ) && isset( $data['status'] ) && 501 === (int) $data['status'] ) {
			$status = 501;
		}

		if ( self::is_model_unavailable( $error ) ) {
			return new WP_Error(
				'bears_ai_model_unavailable',
				$error->get_error_message(),
				array(
					'status'            => 424,
					'retryable'         => false,
					'model_unavailable' => true,
					'tried'             => $tried,
				)
			);
		}

		return new WP_Error(
			$error->get_error_code(),
			$error->get_error_message(),
			array(
				'status'    => $status,
				'retryable' => 501 !== $status && self::is_retryable( $error ),
				'tried'     => $tried,
			)
		);
	}

	/**
	 * Tolerant JSON decoding (strips ``` fences some models add).
	 */
	public static function decode_json( string $raw ): ?array {
		$raw = trim( $raw );
		$raw = preg_replace( '/^```(?:json)?\s*|\s*```$/i', '', $raw );
		$data = json_decode( (string) $raw, true );

		if ( ! is_array( $data ) ) {
			// Last resort: first {...} block.
			if ( preg_match( '/\{.*\}/s', (string) $raw, $m ) ) {
				$data = json_decode( $m[0], true );
			}
		}
		return is_array( $data ) ? $data : null;
	}
}
