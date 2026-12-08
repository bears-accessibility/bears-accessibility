<?php
/**
 * R5 – Table header semantics (WCAG 1.3.1).
 *
 * Deterministic rule finds tables WITHOUT a header section; this BATCH task
 * decides, from the content, whether the first row (and/or first column) is
 * really a header, so BEARS does not blindly promote a data row.
 *
 * @package Bears\Accessibility
 */

namespace Bears\Accessibility\AI\Tasks;

use Bears\Accessibility\AI\Task;
use WP_Error;

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

final class Table_Audit_Task extends Task {

	public function id(): string {
		return 'audit-tables';
	}

	public function version(): string {
		return '3';
	}

	public function system_instruction(): string {
		return <<<'TXT'
You analyse data tables for WCAG 2.2 success criterion 1.3.1 (Info and Relationships).
For each table (first rows only) decide:
- first_row_is_header: the first row contains labels/categories for the columns rather than data;
- first_column_is_header: the first column contains labels for the rows;
- layout_table: the table is used only for visual layout (no data relationships).
- column_labels: ONLY when first_row_is_header is false and the table is a data table: one short label per column
  (as many labels as the first row has cells) for a NEW header row, written in the TARGET LANGUAGE
  (e.g. "Test", "Price"). Otherwise an empty array.
confidence: 0..1. reason: one short sentence in the EXPLANATION LANGUAGE given in the prompt. JSON only.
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
							'id'                     => array( 'type' => 'string' ),
							'first_row_is_header'    => array( 'type' => 'boolean' ),
							'first_column_is_header' => array( 'type' => 'boolean' ),
							'layout_table'           => array( 'type' => 'boolean' ),
							'column_labels'          => array(
								'type'        => 'array',
								'items'       => array( 'type' => 'string' ),
								'description' => 'Labels for a new header row, inserted into the web page: write them in the TARGET LANGUAGE.',
							),
							'confidence'             => array( 'type' => 'number' ),
							'reason'                 => array( 'type' => 'string' ),
						),
						'required'   => array( 'id', 'first_row_is_header', 'first_column_is_header', 'layout_table', 'column_labels', 'confidence', 'reason' ),
					),
				),
			),
			'required'   => array( 'items' ),
		);
	}

	public function prepare( array $input ) {
		$items = array();
		foreach ( self::items( $input, 30 ) as $item ) {
			$rows = array();
			foreach ( array_slice( (array) ( $item['rows'] ?? array() ), 0, 5 ) as $row ) {
				$rows[] = array_map(
					static function ( $cell ) {
						return Table_Audit_Task::cell( $cell );
					},
					array_slice( (array) $row, 0, 8 )
				);
			}
			$items[] = array(
				'id'      => self::text( $item['id'] ?? '', 120 ),
				'caption' => self::text( $item['caption'] ?? '', 200 ),
				'rows'    => $rows,
			);
		}
		if ( ! $items ) {
			return new WP_Error( 'bears_no_items', 'No items', array( 'status' => 400 ) );
		}
		$lang = self::lang( $input['lang'] ?? '' );
		return array(
			'prompt' => 'TARGET LANGUAGE: ' . ( $lang ? self::lang_label( $lang ) : 'English' ) . self::explanation_line( $input ) . "\n\n<tables>\n" . self::to_prompt_json( $items ) . "\n</tables>",
			'files'  => array(),
		);
	}

	public static function cell( $value ): string {
		return self::text( $value, 80 );
	}

	public function validate( array $output, array $input ) {
		$known = array();
		foreach ( self::items( $input, 30 ) as $item ) {
			$known[ (string) ( $item['id'] ?? '' ) ] = true;
		}
		$items = array();
		foreach ( (array) ( $output['items'] ?? array() ) as $row ) {
			$id = (string) ( $row['id'] ?? '' );
			if ( ! isset( $known[ $id ] ) ) {
				continue;
			}
			$labels = array();
			if ( empty( $row['first_row_is_header'] ) && empty( $row['layout_table'] ) ) {
				foreach ( array_slice( (array) ( $row['column_labels'] ?? array() ), 0, 8 ) as $label ) {
					$labels[] = self::text( $label, 60 );
				}
			}
			$items[ $id ] = array(
				'column_labels'          => $labels,
				'first_row_is_header'    => ! empty( $row['first_row_is_header'] ),
				'first_column_is_header' => ! empty( $row['first_column_is_header'] ),
				'layout_table'           => ! empty( $row['layout_table'] ),
				'confidence'             => max( 0, min( 1, (float) ( $row['confidence'] ?? 0.5 ) ) ),
				'reason'                 => self::text( $row['reason'] ?? '', 300 ),
			);
		}
		return array( 'items' => $items );
	}
}
