<?php
/**
 * Small, on-demand text tasks attached to existing BEARS rules:
 *  - alt-shorten   (ImgAltLength: shorten an over-long alt, keep meaning)
 *  - table-caption (TableCaption: propose a caption from the table content)
 *
 * @package Bears\Accessibility
 */

namespace Bears\Accessibility\AI\Tasks;

use Bears\Accessibility\AI\Task;
use WP_Error;

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

final class Alt_Shorten_Task extends Task {

	public function id(): string {
		return 'alt-shorten';
	}

	public function system_instruction(): string {
		return 'You shorten image text alternatives (alt) for screen reader users. Keep the essential information and purpose, drop visual trivia and phrases like "image of". Keep the language of the original alt. Max length is given in the prompt. If the original contains information that cannot fit, set long_description_needed=true. JSON only.';
	}

	public function schema(): ?array {
		return array(
			'type'       => 'object',
			'properties' => array(
				'alt'                     => array( 'type' => 'string' ),
				'long_description_needed' => array( 'type' => 'boolean' ),
			),
			'required'   => array( 'alt', 'long_description_needed' ),
		);
	}

	public function prepare( array $input ) {
		$alt = self::text( $input['alt'] ?? '', 2000 );
		if ( '' === $alt ) {
			return new WP_Error( 'bears_no_items', 'Empty alt', array( 'status' => 400 ) );
		}
		$max = max( 40, min( 150, (int) ( $input['max'] ?? 120 ) ) );
		return array(
			'prompt' => "MAX LENGTH: {$max} characters\nCAPTION: " . self::text( $input['caption'] ?? '', 300 ) . "\nORIGINAL ALT: {$alt}",
			'files'  => array(),
		);
	}

	public function validate( array $output, array $input ) {
		$max = max( 40, min( 150, (int) ( $input['max'] ?? 120 ) ) );
		$alt = self::clean_suggestion( $output['alt'] ?? '', 400 );
		if ( '' === $alt ) {
			return new WP_Error( 'bears_ai_invalid', 'Empty', array( 'retryable' => true ) );
		}
		if ( mb_strlen( $alt ) > $max ) {
			return new WP_Error( 'bears_ai_invalid', 'Still too long', array( 'retryable' => true ) );
		}
		return array(
			'alt'                     => $alt,
			'long_description_needed' => ! empty( $output['long_description_needed'] ),
		);
	}
}

final class Table_Caption_Task extends Task {

	public function id(): string {
		return 'table-caption';
	}

	public function system_instruction(): string {
		return 'You write captions for data tables (HTML <caption>, WCAG 1.3.1). The caption names what the table shows (subject, scope, period/unit if visible), in the TARGET LANGUAGE, ideally under 80 characters, no trailing period, no "Table:" prefix. Do not invent facts that are not in the table or context. JSON only.';
	}

	public function schema(): ?array {
		return array(
			'type'       => 'object',
			'properties' => array(
				'caption' => array( 'type' => 'string' ),
			),
			'required'   => array( 'caption' ),
		);
	}

	public function prepare( array $input ) {
		$rows = array();
		foreach ( array_slice( (array) ( $input['rows'] ?? array() ), 0, 8 ) as $row ) {
			$rows[] = array_map( array( Table_Audit_Task::class, 'cell' ), array_slice( (array) $row, 0, 8 ) );
		}
		if ( ! $rows ) {
			return new WP_Error( 'bears_no_items', 'Empty table', array( 'status' => 400 ) );
		}
		$lang = self::lang( $input['lang'] ?? '' );
		return array(
			'prompt' => 'TARGET LANGUAGE: ' . ( $lang ? self::lang_label( $lang ) : 'the language of the table' )
				. "\nNEAREST HEADING: " . self::text( $input['heading'] ?? '', 200 )
				. "\nTEXT BEFORE: " . self::text( $input['before_text'] ?? '', 500 )
				. "\n\n<table>\n" . self::to_prompt_json( $rows ) . "\n</table>",
			'files'  => array(),
		);
	}

	public function validate( array $output, array $input ) {
		$caption = self::clean_suggestion( $output['caption'] ?? '', 160 );
		$caption = (string) preg_replace( '/^(table|táblázat)\s*\d*\s*[:.\-–]\s*/iu', '', $caption );
		$caption = rtrim( $caption, '.' );
		return '' === $caption
			? new WP_Error( 'bears_ai_invalid', 'Empty', array( 'retryable' => true ) )
			: array( 'caption' => $caption );
	}
}
