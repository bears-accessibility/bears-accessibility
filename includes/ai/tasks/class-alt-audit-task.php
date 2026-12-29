<?php
/**
 * Meaning check of the text alternatives already written: does the text fit
 * the picture, and does it say anything about it?
 *
 * @package Bears\Accessibility
 */

namespace Bears\Accessibility\AI\Tasks;

use Bears\Accessibility\AI\Image_Loader;

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

final class Alt_Audit_Task extends Audit_Task {

	public function id(): string {
		return 'audit-alts';
	}

	public function is_vision(): bool {
		return true;
	}

	protected function max_items(): int {
		return 6;
	}

	public function system_instruction(): string {
		return 'You check existing text alternatives of images on a web page (WCAG 1.1.1). The images are attached in the order of the items. Report an item ONLY when its text is clearly wrong: "mismatch" = it describes something the image does not show or contradicts it; "no_meaning" = it says nothing about the image (e.g. a camera file name, a random word, "picture"). A short, general or imperfect but correct text is "ok" and is NOT reported. Do not report a text because you could write a better one. Names of people, places or events cannot be seen in a picture: never call them wrong for that reason. For each reported item give a correct, concise suggestion (at most 125 characters, no "image of") and one short reason. JSON only.';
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
							'id'         => array( 'type' => 'string' ),
							'verdict'    => array( 'type' => 'string', 'enum' => array( 'mismatch', 'no_meaning' ) ),
							'suggestion' => array( 'type' => 'string' ),
							'reason'     => array( 'type' => 'string' ),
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
		$files = array();
		foreach ( self::items( $input, $this->max_items() ) as $item ) {
			$image = Image_Loader::load( absint( $item['attachment_id'] ?? 0 ), esc_url_raw( (string) ( $item['url'] ?? '' ) ) );
			if ( is_wp_error( $image ) ) {
				continue; // An unreadable image is simply not judged.
			}
			$files[] = $image['data_uri'];
			$items[] = array(
				'image'   => count( $files ),
				'id'      => self::text( $item['id'] ?? '', 120 ),
				'alt'     => self::text( $item['alt'] ?? '', 300 ),
				'caption' => self::text( $item['caption'] ?? '', 200 ),
				'heading' => self::text( $item['heading'] ?? '', 200 ),
			);
		}
		if ( ! $items ) {
			return $this->no_items();
		}
		$lang = self::lang( $input['lang'] ?? '' );
		return array(
			'prompt' => 'TARGET LANGUAGE: ' . ( $lang ? self::lang_label( $lang ) : 'the language of the content' ) . self::explanation_line( $input, 'suggestion' ) . "\n\n<items>\n" . self::to_prompt_json( $items ) . "\n</items>",
			'files'  => $files,
		);
	}

	public function validate( array $output, array $input ) {
		$known = $this->known_items( $input );
		$items = array();
		foreach ( $this->answered( $output, $known ) as $id => $row ) {
			$verdict    = (string) ( $row['verdict'] ?? '' );
			$suggestion = self::clean_suggestion( $row['suggestion'] ?? '', 150 );
			if ( ! in_array( $verdict, array( 'mismatch', 'no_meaning' ), true ) || '' === $suggestion ) {
				continue;
			}
			$items[ $id ] = array(
				'verdict'    => $verdict,
				'suggestion' => $suggestion,
				'reason'     => self::text( $row['reason'] ?? '', 300 ),
			);
		}
		return array( 'items' => $items );
	}
}
