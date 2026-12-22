<?php
/**
 * R3 – Heading content (WCAG 2.4.6 Headings and Labels, 1.3.1).
 *
 * BATCH task: the whole outline (all headings + a short excerpt of the content
 * under each, plus paragraphs that look like headings) goes in ONE request.
 * Heading LEVELS are handled by deterministic rules, not by the model.
 *
 * @package Bears\Accessibility
 */

namespace Bears\Accessibility\AI\Tasks;

use Bears\Accessibility\AI\Task;
use WP_Error;

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

final class Heading_Audit_Task extends Task {

	public function id(): string {
		return 'audit-headings';
	}

	public function version(): string {
		return '4'; // alternatives for vague headings
	}

	public function system_instruction(): string {
		return <<<'TXT'
You review the heading outline of a web page for WCAG 2.2 success criterion 2.4.6 (Headings and Labels: headings describe topic or purpose) and 1.3.1 (structure is conveyed by markup).

Each item has: id, kind ("heading" or "paragraph"), level (for headings), text, and the excerpt of the content that follows it (until the next heading).

For kind="heading" return one of:
- "vague": the heading does not tell what the section is about (e.g. "Information", "Part 2", "More", an emoji, a single generic word) given its content.
  Generic catch-all words are ALWAYS vague in any language, however short the section is:
  e.g. "Other", "Misc", "Details", "Info", "More" / "Egyéb", "Továbbiak", "Részletek", "Információ" / "Sonstiges", "Weiteres", "Mehr";
- "mismatch": the heading clearly describes something other than the content below it;
- "not_heading": the text is really a sentence/paragraph or a note, not a section title (suggest converting it to a paragraph).
For kind="paragraph" return:
- "should_be_heading": the paragraph is visually a section title (short, introduces the following content) and should be marked up as a heading; give "suggested_level" relative to the surrounding headings.
Do NOT report headings that are fine. Do not report levels/hierarchy problems (handled elsewhere). Be conservative with specific headings: a short heading that names the topic of its content is fine (e.g. "Parking" above a parking paragraph).

For "vague"/"mismatch": suggestion = improved heading text in the TARGET LANGUAGE, concise (ideally under 60 characters), keeping the author's meaning and terminology; never invent facts not in the excerpt. alternatives = up to 2 other good headings for the same section, different in wording or focus (same rules); [] for other verdicts.
For "not_heading": suggestion = "".
For "should_be_heading": suggestion = the paragraph text (lightly trimmed if needed).
The "reason" field (one short sentence for the editor) is written in the EXPLANATION LANGUAGE given in the prompt, while suggestions are always in the TARGET LANGUAGE.
JSON only.
TXT;
	}

	public function schema(): ?array {
		return array(
			'type'       => 'object',
			'properties' => array(
				'items' => array(
					'type'  => 'array',
					'items' => array(
						'type'       => 'object',
						'properties' => array(
							'id'              => array( 'type' => 'string' ),
							'verdict'         => array( 'type' => 'string', 'enum' => array( 'vague', 'mismatch', 'not_heading', 'should_be_heading' ) ),
							'suggestion'      => array( 'type' => 'string' ),
							'alternatives'    => array( 'type' => 'array', 'items' => array( 'type' => 'string' ) ),
							'suggested_level' => array( 'type' => 'integer' ),
							'reason'          => array( 'type' => 'string' ),
						),
						'required'   => array( 'id', 'verdict', 'suggestion', 'reason' ),
					),
				),
			),
			'required'   => array( 'items' ),
		);
	}

	public function prepare( array $input ) {
		$items = array();
		foreach ( self::items( $input, 80 ) as $item ) {
			$items[] = array_filter(
				array(
					'id'      => self::text( $item['id'] ?? '', 120 ),
					'kind'    => 'paragraph' === ( $item['kind'] ?? '' ) ? 'paragraph' : 'heading',
					'level'   => isset( $item['level'] ) ? (int) $item['level'] : null,
					'text'    => self::text( $item['text'] ?? '', 300 ),
					'excerpt' => self::text( $item['excerpt'] ?? '', 600 ),
				),
				static function ( $v ) {
					return null !== $v && '' !== $v;
				}
			);
		}
		if ( ! $items ) {
			return new WP_Error( 'bears_no_items', 'No items', array( 'status' => 400 ) );
		}
		$lang  = self::lang( $input['lang'] ?? '' );
		$title = self::text( $input['post_title'] ?? '', 200 );

		return array(
			'prompt' => 'TARGET LANGUAGE: ' . ( $lang ? self::lang_label( $lang ) : 'the language of the content' ) . self::explanation_line( $input, 'suggestion' ) . "\nPAGE TITLE (H1): {$title}\n\n<outline>\n" . self::to_prompt_json( $items ) . "\n</outline>",
			'files'  => array(),
		);
	}

	public function validate( array $output, array $input ) {
		$known = array();
		foreach ( self::items( $input, 80 ) as $item ) {
			$known[ (string) ( $item['id'] ?? '' ) ] = array(
				'kind' => 'paragraph' === ( $item['kind'] ?? '' ) ? 'paragraph' : 'heading',
				'text' => self::text( $item['text'] ?? '', 300 ),
			);
		}

		$items = array();
		foreach ( (array) ( $output['items'] ?? array() ) as $row ) {
			$id      = (string) ( $row['id'] ?? '' );
			$verdict = (string) ( $row['verdict'] ?? '' );
			if ( ! isset( $known[ $id ] ) ) {
				continue;
			}
			$kind = $known[ $id ]['kind'];
			// Verdict must match the kind of the item.
			if ( ( 'paragraph' === $kind ) !== ( 'should_be_heading' === $verdict ) ) {
				continue;
			}
			$suggestion = self::clean_suggestion( $row['suggestion'] ?? '', 120 );
			if ( in_array( $verdict, array( 'vague', 'mismatch' ), true ) && ( '' === $suggestion || mb_strtolower( $suggestion ) === mb_strtolower( $known[ $id ]['text'] ) ) ) {
				continue;
			}
			$level = isset( $row['suggested_level'] ) ? max( 2, min( 6, (int) $row['suggested_level'] ) ) : 2;

			$items[ $id ] = array(
				'verdict'         => $verdict,
				'suggestion'      => 'not_heading' === $verdict ? '' : $suggestion,
				'alternatives'    => in_array( $verdict, array( 'vague', 'mismatch' ), true ) ? array_values( array_unique( array_filter( array_map( static function ( $a ) use ( $suggestion, $known, $id ) {
					$a = self::clean_suggestion( (string) $a, 120 );
					return ( '' === $a || mb_strtolower( $a ) === mb_strtolower( $suggestion ) || mb_strtolower( $a ) === mb_strtolower( $known[ $id ]['text'] ) ) ? '' : $a;
				}, array_slice( (array) ( $row['alternatives'] ?? array() ), 0, 2 ) ) ) ) ) : array(),
				'suggested_level' => 'should_be_heading' === $verdict ? $level : null,
				'reason'          => self::text( $row['reason'] ?? '', 300 ),
			);
		}
		return array( 'items' => $items );
	}
}
