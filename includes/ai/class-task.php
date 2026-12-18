<?php
/**
 * Base class for BEARS AI tasks.
 *
 * One task = one PHP file in includes/ai/tasks/ (prompt, JSON schema,
 * input preparation, output validation) + one JS rule that uses it.
 *
 * @package Bears\Accessibility
 */

namespace Bears\Accessibility\AI;

use WP_Error;

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

abstract class Task {

	/** REST slug, e.g. "alt-text". */
	abstract public function id(): string;

	/** Bump when the prompt/schema changes (invalidates the cache). */
	public function version(): string {
		return '1';
	}

	/** Needs a vision-capable model? */
	public function is_vision(): bool {
		return false;
	}

	/** Sends an audio file: needs a model that accepts audio input. */
	public function is_audio(): bool {
		return false;
	}

	abstract public function system_instruction(): string;

	/** JSON schema of the expected answer (subset supported by all providers). */
	abstract public function schema(): ?array;

	/**
	 * @return array{prompt:string, files:string[]}|WP_Error
	 */
	abstract public function prepare( array $input );

	/**
	 * Formal and structural checks of the model answer, run before the
	 * suggestion reaches the editor. Semantic correctness is left to the
	 * editor, who accepts, edits or rejects the suggestion.
	 *
	 * @return array|WP_Error
	 */
	abstract public function validate( array $output, array $input );

	/* ---------- helpers ---------- */

	protected static function text( $value, int $max = 1000 ): string {
		$value = is_scalar( $value ) ? (string) $value : '';
		$value = trim( preg_replace( '/\s+/u', ' ', wp_strip_all_tags( $value ) ) );
		return mb_substr( $value, 0, $max );
	}

	protected static function lang( $value ): string {
		$value = is_string( $value ) ? trim( $value ) : '';
		$value = str_replace( '_', '-', $value );
		return preg_match( '/^[a-zA-Z]{2,3}(-[a-zA-Z0-9]{2,8})*$/', $value ) ? $value : '';
	}

	protected static function primary_lang( string $lang ): string {
		return strtolower( explode( '-', $lang )[0] );
	}

	/** Human readable language name for prompts (falls back to the tag). */
	protected static function lang_label( string $lang ): string {
		$names = array(
			'hu' => 'Hungarian',
			'en' => 'English',
			'de' => 'German',
			'fr' => 'French',
			'es' => 'Spanish',
			'it' => 'Italian',
			'sk' => 'Slovak',
			'ro' => 'Romanian',
			'hr' => 'Croatian',
			'sr' => 'Serbian',
			'pl' => 'Polish',
			'cs' => 'Czech',
		);
		$primary = self::primary_lang( $lang );
		return isset( $names[ $primary ] ) ? $names[ $primary ] . " ({$lang})" : $lang;
	}

	/**
	 * Two languages, never mixed up:
	 *  - TARGET LANGUAGE: language of the CONTENT; everything that is inserted
	 *    into the page (alt, link text, heading, caption) is written in it;
	 *  - EXPLANATION LANGUAGE: language of the EDITOR'S ADMIN UI; only the
	 *    "reason" shown in the sidebar is written in it.
	 */
	/** [ target language label, explanation (UI) language label ] for an input. */
	public static function language_names( array $input ): array {
		$target = self::lang( $input['lang'] ?? '' );
		$ui     = self::lang( $input['ui_lang'] ?? '' );
		return array(
			$target ? self::lang_label( $target ) : '',
			$ui ? self::lang_label( $ui ) : 'English',
		);
	}

	protected static function explanation_line( array $input, string $content_fields = '' ): string {
		$ui     = self::lang( $input['ui_lang'] ?? '' );
		$ui     = $ui ? self::lang_label( $ui ) : 'English';
		$target = self::lang( $input['lang'] ?? '' );
		$target = $target ? self::lang_label( $target ) : 'the language of the page content';

		$rules = "\n\nLANGUAGE RULES (strict, per field):";
		if ( '' !== $content_fields ) {
			$rules .= "\n- {$content_fields}: write in {$target}. This text is inserted into the web page, so it MUST be in the page language, even when the editor's interface language is different.";
		}
		$rules .= "\n- reason: write in {$ui}. It is only shown to the editor in the sidebar.";
		if ( '' !== $content_fields && 0 !== strcasecmp( $ui, $target ) ) {
			$rules .= "\n- Never write {$content_fields} in {$ui}.";
		}
		return $rules;
	}

	protected static function items( array $input, int $max ): array {
		$items = isset( $input['items'] ) && is_array( $input['items'] ) ? $input['items'] : array();
		return array_slice( array_values( $items ), 0, $max );
	}

	protected static function to_prompt_json( $data ): string {
		return (string) wp_json_encode( $data, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES | JSON_PRETTY_PRINT );
	}

	/** Strips quotes / trailing dot / markdown the model may add. */
	protected static function clean_suggestion( $value, int $max ): string {
		$value = self::text( $value, $max * 2 );
		$value = trim( $value, " \t\n\r\0\x0B\"'„”“«»`*" );
		return mb_substr( $value, 0, $max );
	}

	/** Title of an internal destination URL, if it belongs to this site. */
	protected static function internal_title( string $url ): string {
		if ( '' === $url ) {
			return '';
		}
		$post_id = url_to_postid( $url );
		return $post_id ? self::text( get_the_title( $post_id ), 200 ) : '';
	}
}
