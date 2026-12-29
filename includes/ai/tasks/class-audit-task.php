<?php
/**
 * What the batch audits share: the items sent by the editor are limited, an
 * empty list is refused, and answers about unknown ids are dropped.
 *
 * @package Bears\Accessibility
 */

namespace Bears\Accessibility\AI\Tasks;

use Bears\Accessibility\AI\Task;
use WP_Error;

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

abstract class Audit_Task extends Task {

	/** Most items taken from one request. */
	protected function max_items(): int {
		return 80;
	}

	protected function no_items(): WP_Error {
		return new WP_Error( 'bears_no_items', 'No items', array( 'status' => 400 ) );
	}

	/** Items of the request by id. */
	protected function known_items( array $input ): array {
		$known = array();
		foreach ( self::items( $input, $this->max_items() ) as $item ) {
			$known[ (string) ( $item['id'] ?? '' ) ] = $item;
		}
		return $known;
	}

	/** Rows of the model answer that belong to a known item: id => row. */
	protected function answered( array $output, array $known ): array {
		$rows = array();
		foreach ( (array) ( $output['items'] ?? array() ) as $row ) {
			$id = (string) ( $row['id'] ?? '' );
			if ( isset( $known[ $id ] ) ) {
				$rows[ $id ] = (array) $row;
			}
		}
		return $rows;
	}
}
