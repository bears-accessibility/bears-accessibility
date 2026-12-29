<?php
/**
 * R4 – Language of parts (WCAG 3.1.2).
 *
 * BATCH task: the editor runs a local language detector (franc, trigram based)
 * on sentences / quoted / emphasized segments and sends ONLY the blocks that
 * contain likely foreign passages, in ONE request. The model returns the exact
 * substrings to mark and their BCP 47 language tags.
 *
 * @package Bears\Accessibility
 */

namespace Bears\Accessibility\AI\Tasks;

use WP_Error;

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

final class Language_Audit_Task extends Audit_Task {

	protected function max_items(): int {
		return 60;
	}

	public function id(): string {
		return 'audit-language';
	}

	public function version(): string {
		return '3';
	}

	public function system_instruction(): string {
		return <<<'TXT'
You identify passages whose human language differs from the page language, for WCAG 2.2 success criterion 3.1.2 (Language of Parts), so that they can be marked up with a lang attribute.

Mark a passage only if a screen reader would mispronounce it with the page language voice: quotations, titles of works, sentences or phrases in another language.
Do NOT mark (WCAG 3.1.2 exceptions):
- proper names (people, places, organizations, brands, products), even if foreign;
- technical terms and abbreviations used in the page language (e.g. "WordPress", "plugin", "e-mail", "PDF");
- loanwords and phrases that are part of the page language's vernacular (e.g. "fair play", "know-how", "status quo");
- single words of indeterminate language, code, URLs, e-mail addresses, numbers.

For each passage return: the item id, the EXACT substring as it appears in the item text (copy character by character, no added or removed punctuation; do NOT include the surrounding quotation marks), and its BCP 47 language tag (e.g. "en", "de", "la", "fr"). Prefer whole phrases/sentences over single words. Hints from a local detector may be wrong: verify them.
The optional "reason" field is written in the EXPLANATION LANGUAGE given in the prompt.
Return an empty list if there is nothing to mark. JSON only.
TXT;
	}

	public function schema(): ?array {
		return array(
			'type'       => 'object',
			'properties' => array(
				'spans' => array(
					'type'  => 'array',
					'items' => array(
						'type'       => 'object',
						'properties' => array(
							'id'     => array( 'type' => 'string' ),
							'text'   => array( 'type' => 'string' ),
							'lang'   => array( 'type' => 'string' ),
							'reason' => array( 'type' => 'string' ),
						),
						'required'   => array( 'id', 'text', 'lang' ),
					),
				),
			),
			'required'   => array( 'spans' ),
		);
	}

	public function prepare( array $input ) {
		$items = array();
		foreach ( self::items( $input, $this->max_items() ) as $item ) {
			$hints = array();
			foreach ( (array) ( $item['hints'] ?? array() ) as $hint ) {
				$hints[] = array(
					'segment' => self::text( $hint['text'] ?? '', 300 ),
					'guess'   => self::lang( $hint['lang'] ?? '' ),
				);
			}
			$items[] = array_filter(
				array(
					'id'    => self::text( $item['id'] ?? '', 120 ),
					'text'  => self::text( $item['text'] ?? '', 1500 ),
					'hints' => $hints,
				)
			);
		}
		$lang = self::lang( $input['lang'] ?? '' );
		if ( ! $items || ! $lang ) {
			return new WP_Error( 'bears_no_items', 'No items or page language', array( 'status' => 400 ) );
		}

		return array(
			'prompt' => 'PAGE LANGUAGE: ' . self::lang_label( $lang ) . self::explanation_line( $input ) . "\n\n<items>\n" . self::to_prompt_json( $items ) . "\n</items>",
			'files'  => array(),
		);
	}

	public function validate( array $output, array $input ) {
		$page  = self::primary_lang( self::lang( $input['lang'] ?? '' ) );
		$texts = array();
		foreach ( self::items( $input, $this->max_items() ) as $item ) {
			$texts[ (string) ( $item['id'] ?? '' ) ] = self::text( $item['text'] ?? '', 1500 );
		}

		$spans = array();
		foreach ( (array) ( $output['spans'] ?? array() ) as $row ) {
			$id   = (string) ( $row['id'] ?? '' );
			// Quotation marks belong to the surrounding sentence, not to the passage.
			$text = (string) preg_replace( '/^[\s"\'\x{201E}\x{201C}\x{201D}\x{201A}\x{2018}\x{2019}\x{00AB}\x{00BB}\x{2039}\x{203A}\x{300C}\x{300D}(\[]+|[\s"\'\x{201E}\x{201C}\x{201D}\x{201A}\x{2018}\x{2019}\x{00AB}\x{00BB}\x{2039}\x{203A}\x{300C}\x{300D})\]]+$/u', '', (string) ( $row['text'] ?? '' ) );
			$lang = self::lang( $row['lang'] ?? '' );
			if ( ! isset( $texts[ $id ] ) || '' === $text || '' === $lang ) {
				continue;
			}
			if ( self::primary_lang( $lang ) === $page ) {
				continue; // Same language as the page – nothing to mark.
			}
			if ( false === mb_strpos( $texts[ $id ], $text ) ) {
				continue; // Must be an exact substring, otherwise it cannot be applied.
			}
			$spans[ $id ][] = array(
				'text'   => $text,
				'lang'   => $lang,
				'reason' => self::text( $row['reason'] ?? '', 200 ),
			);
		}
		return array( 'items' => $spans );
	}
}
