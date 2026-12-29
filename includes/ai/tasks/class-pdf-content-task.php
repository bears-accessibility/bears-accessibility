<?php
/**
 * The content of a short PDF from the Media Library as headings, paragraphs,
 * lists and tables, so it can be put on the page as blocks.
 *
 * @package Bears\Accessibility
 */

namespace Bears\Accessibility\AI\Tasks;

use Bears\Accessibility\AI\Task;
use WP_Error;

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

final class Pdf_Content_Task extends Task {
	use Target_Language;

	const MAX_BYTES = 10485760;
	const MAX_PAGES = 5;

	public function id(): string {
		return 'pdf-content';
	}

	public function is_vision(): bool {
		return true;
	}

	public function system_instruction(): string {
		return 'You copy the content of a PDF into structured parts for a web page. Copy the text exactly, in its own language, in reading order; never summarise, translate, correct or add anything. Keep every number, date, time and price as written. Use "heading" (level 2 or 3), "paragraph", "list" (items) and "table" (rows; the first row is the header). Leave out page numbers and repeated page headers or footers. Write a web address that is in the text as [text](url). Put into "unreadable" a short note about anything you could not read or had to leave out (empty if nothing). Give the number of pages of the document. JSON only.';
	}

	public function schema(): ?array {
		$strings = array( 'type' => 'array', 'items' => array( 'type' => 'string' ) );
		return array(
			'type'       => 'object',
			'properties' => array(
				'pages'      => array( 'type' => 'integer' ),
				'unreadable' => array( 'type' => 'string' ),
				'sections'   => array(
					'type'  => 'array',
					'items' => array(
						'type'       => 'object',
						'properties' => array(
							'type'  => array( 'type' => 'string', 'enum' => array( 'heading', 'paragraph', 'list', 'table' ) ),
							'level' => array( 'type' => 'integer' ),
							'text'  => array( 'type' => 'string' ),
							'items' => $strings,
							'rows'  => array( 'type' => 'array', 'items' => $strings ),
						),
						'required'   => array( 'type', 'level', 'text', 'items', 'rows' ),
					),
				),
			),
			'required'   => array( 'pages', 'unreadable', 'sections' ),
		);
	}

	private static function too_long(): WP_Error {
		return new WP_Error( 'bears_pdf_too_long', __( 'This PDF is too long to be put on the page (at most 5 pages and 10 MB).', 'bears-accessibility' ), array( 'status' => 413 ) );
	}

	public function prepare( array $input ) {
		$id = absint( $input['attachment_id'] ?? 0 );
		if ( ! $id && ! empty( $input['url'] ) ) {
			$id = (int) attachment_url_to_postid( esc_url_raw( (string) $input['url'] ) );
		}
		if ( ! $id || 'application/pdf' !== get_post_mime_type( $id ) ) {
			return new WP_Error( 'bears_not_in_media', __( 'Only a PDF in the Media Library can be read.', 'bears-accessibility' ), array( 'status' => 400 ) );
		}
		if ( ! current_user_can( 'read_post', $id ) ) {
			return new WP_Error( 'bears_forbidden', __( 'You cannot use this file.', 'bears-accessibility' ), array( 'status' => 403 ) );
		}
		$path = get_attached_file( $id );
		$size = $path && file_exists( $path ) ? (int) filesize( $path ) : 0;
		if ( ! $size ) {
			return new WP_Error( 'bears_pdf_missing', __( 'The PDF could not be read.', 'bears-accessibility' ), array( 'status' => 404 ) );
		}
		if ( $size > self::MAX_BYTES ) {
			return self::too_long();
		}
		$data = file_get_contents( $path ); // phpcs:ignore WordPress.WP.AlternativeFunctions.file_get_contents_file_get_contents
		if ( false === $data ) {
			return new WP_Error( 'bears_pdf_missing', __( 'The PDF could not be read.', 'bears-accessibility' ), array( 'status' => 404 ) );
		}
		// Page count where the file states it openly (compressed files do not).
		if ( preg_match_all( '#/Type\s*/Pages\b[^>]*?/Count\s+(\d+)#s', $data, $m ) && max( array_map( 'intval', $m[1] ) ) > self::MAX_PAGES ) {
			return self::too_long();
		}
		return array(
			'prompt' => 'Copy the content of the attached PDF.' . self::explanation_line( $input ),
			'files'  => array( 'data:application/pdf;base64,' . base64_encode( $data ) ), // phpcs:ignore WordPress.PHP.DiscouragedPHPFunctions.obfuscation_base64_encode
		);
	}

	public function validate( array $output, array $input ) {
		if ( (int) ( $output['pages'] ?? 0 ) > self::MAX_PAGES ) {
			return self::too_long();
		}
		$line  = static function ( $value ) {
			return self::text( $value, 2000 );
		};
		$parts = array();
		foreach ( array_slice( (array) ( $output['sections'] ?? array() ), 0, 200 ) as $part ) {
			$type = (string) ( $part['type'] ?? '' );
			if ( 'heading' === $type || 'paragraph' === $type ) {
				$text = $line( $part['text'] ?? '' );
				if ( '' !== $text ) {
					$parts[] = array( 'type' => $type, 'text' => $text, 'level' => max( 2, min( 4, (int) ( $part['level'] ?? 2 ) ) ) );
				}
			} elseif ( 'list' === $type ) {
				$items = array_values( array_filter( array_map( $line, array_slice( (array) ( $part['items'] ?? array() ), 0, 100 ) ) ) );
				if ( $items ) {
					$parts[] = array( 'type' => $type, 'items' => $items );
				}
			} elseif ( 'table' === $type ) {
				$rows = array();
				foreach ( array_slice( (array) ( $part['rows'] ?? array() ), 0, 100 ) as $row ) {
					$rows[] = array_map( $line, array_slice( (array) $row, 0, 10 ) );
				}
				if ( $rows ) {
					$width   = max( array_map( 'count', $rows ) );
					$parts[] = array(
						'type' => $type,
						'rows' => array_map(
							static function ( $r ) use ( $width ) {
								return array_pad( $r, $width, '' );
							},
							$rows
						),
					);
				}
			}
		}
		if ( ! $parts ) {
			return new WP_Error( 'bears_ai_bad_json', __( 'The AI response could not be processed.', 'bears-accessibility' ), array( 'status' => 502, 'retryable' => true ) );
		}
		return array( 'sections' => $parts, 'unreadable' => self::text( $output['unreadable'] ?? '', 500 ) );
	}
}
