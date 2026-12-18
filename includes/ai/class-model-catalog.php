<?php
/**
 * Lists the AI models available through the providers connected in
 * Settings → Connectors (WordPress AI Client provider registry).
 *
 * Listing may call the provider's API (e.g. Gemini "models" endpoint),
 * so the result is cached and refreshed on demand from the settings page.
 *
 * @package Bears\Accessibility
 */

namespace Bears\Accessibility\AI;

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

final class Model_Catalog {

	const TRANSIENT = 'bears_accessibility_ai_models_v2'; // v2: models carry the audio flag

	/**
	 * @return array{providers: list<array{id:string,name:string,models:list<array{id:string,name:string,vision:bool}>}>, errors: array<string,string>, fetched: int}
	 */
	public static function get( bool $refresh = false ): array {
		if ( ! $refresh ) {
			$cached = get_transient( self::TRANSIENT );
			// Valid only while the same providers are connected: after a provider
			// plugin is switched off or on (or a key is added), list them again.
			if ( is_array( $cached ) && ( $cached['signature'] ?? '' ) === self::signature() ) {
				return $cached;
			}
		}

		$result = array(
			'providers' => array(),
			'errors'    => array(),
			'fetched'   => time(),
			'signature' => self::signature(),
		);

		if ( ! class_exists( '\WordPress\AiClient\AiClient' ) ) {
			return $result;
		}

		try {
			$registry = \WordPress\AiClient\AiClient::defaultRegistry();
			$ids      = $registry->getRegisteredProviderIds();
		} catch ( \Throwable $e ) {
			$result['errors']['registry'] = $e->getMessage();
			return $result;
		}

		foreach ( $ids as $provider_id ) {
			try {
				if ( ! $registry->isProviderConfigured( $provider_id ) ) {
					continue; // Registered but no credentials in Connectors.
				}
				$class    = $registry->getProviderClassName( $provider_id );
				$provider = $class::metadata();
				$models   = array();

				foreach ( $class::modelMetadataDirectory()->listModelMetadata() as $model ) {
					if ( ! self::supports_text_generation( $model ) ) {
						continue;
					}
					$models[] = array(
						'id'     => $model->getId(),
						'name'   => $model->getName(),
						'vision' => self::supports_image_input( $model ),
						'audio'  => self::supports_audio_input( $model ),
					);
				}

				usort(
					$models,
					static function ( $a, $b ) {
						return strcmp( $a['id'], $b['id'] );
					}
				);

				$result['providers'][] = array(
					'id'     => (string) $provider_id,
					'name'   => $provider->getName(),
					'models' => $models,
				);
			} catch ( \Throwable $e ) {
				$result['errors'][ (string) $provider_id ] = $e->getMessage();
			}
		}

		// An empty list is usually temporary (a provider plugin being set up): keep it briefly.
		set_transient( self::TRANSIENT, $result, $result['providers'] ? 12 * HOUR_IN_SECONDS : 5 * MINUTE_IN_SECONDS );
		return $result;
	}

	/** The connected (configured) provider IDs, as a short fingerprint. */
	private static function signature(): string {
		if ( ! class_exists( '\WordPress\AiClient\AiClient' ) ) {
			return 'none';
		}
		try {
			$registry = \WordPress\AiClient\AiClient::defaultRegistry();
			$ids      = array();
			foreach ( $registry->getRegisteredProviderIds() as $provider_id ) {
				if ( $registry->isProviderConfigured( $provider_id ) ) {
					$ids[] = (string) $provider_id;
				}
			}
			sort( $ids );
			return md5( implode( ',', $ids ) );
		} catch ( \Throwable $e ) {
			return 'error';
		}
	}

	/** Forget the list (e.g. when any plugin is switched on or off). */
	public static function flush(): void {
		delete_transient( self::TRANSIENT );
	}

	/** "provider::model" keys of all listed models (for validation). */
	public static function keys( bool $vision_only = false ): array {
		$keys = array();
		foreach ( self::get()['providers'] as $provider ) {
			foreach ( $provider['models'] as $model ) {
				if ( ! $vision_only || $model['vision'] ) {
					$keys[] = $provider['id'] . '::' . $model['id'];
				}
			}
		}
		return $keys;
	}

	private static function supports_text_generation( $model ): bool {
		$wanted = class_exists( '\WordPress\AiClient\Providers\Models\Enums\CapabilityEnum' )
			? \WordPress\AiClient\Providers\Models\Enums\CapabilityEnum::textGeneration()->value
			: 'text_generation';
		foreach ( $model->getSupportedCapabilities() as $capability ) {
			if ( $wanted === $capability->value ) {
				return true;
			}
		}
		return false;
	}

	/**
	 * Audio-capable models of the connected providers, as AI client
	 * preferences ([ provider, model ]). Uses only the stored list unless
	 * $refresh: the editor must not wait for providers to list their models.
	 *
	 * @return list<array{0:string,1:string}>|null Null: not known yet.
	 */
	public static function audio_models( bool $refresh = true ): ?array {
		if ( ! $refresh ) {
			$cached = get_transient( self::TRANSIENT );
			if ( ! is_array( $cached ) || ( $cached['signature'] ?? '' ) !== self::signature() ) {
				return null;
			}
		}
		$models = array();
		foreach ( ( $refresh ? self::get() : $cached )['providers'] as $provider ) {
			foreach ( $provider['models'] as $model ) {
				if ( ! empty( $model['audio'] ) ) {
					$models[] = array( $provider['id'], $model['id'] );
				}
			}
		}
		return $models;
	}

	/** Does the model accept text + audio input (needed for transcripts)? */
	private static function supports_audio_input( $model ): bool {
		if ( ! class_exists( '\WordPress\AiClient\Messages\Enums\ModalityEnum' ) ) {
			return false;
		}
		return self::supports_input(
			$model,
			array(
				\WordPress\AiClient\Messages\Enums\ModalityEnum::text(),
				\WordPress\AiClient\Messages\Enums\ModalityEnum::audio(),
			)
		);
	}

	/** Does the model accept text + image input (needed for alt text)? */
	private static function supports_image_input( $model ): bool {
		if ( ! class_exists( '\WordPress\AiClient\Messages\Enums\ModalityEnum' ) ) {
			return false;
		}
		return self::supports_input(
			$model,
			array(
				\WordPress\AiClient\Messages\Enums\ModalityEnum::text(),
				\WordPress\AiClient\Messages\Enums\ModalityEnum::image(),
			)
		);
	}

	private static function supports_input( $model, array $wanted ): bool {
		// Compare with the SDK's own enum value (it is not the snake_case constant).
		$option_name = \WordPress\AiClient\Providers\Models\Enums\OptionEnum::inputModalities()->value;
		foreach ( $model->getSupportedOptions() as $option ) {
			if ( $option_name === $option->getName()->value ) {
				return $option->isSupportedValue( $wanted );
			}
		}
		return false;
	}
}
