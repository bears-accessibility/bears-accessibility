<?php
/**
 * On-demand names for the site editor cards: a menu item, a social icon link
 * or a whole navigation menu.
 *
 * @package Bears\Accessibility
 */

namespace Bears\Accessibility\AI\Tasks;

use Bears\Accessibility\AI\Task;
use WP_Error;

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

final class Short_Name_Task extends Task {

	public function id(): string {
		return 'short-name';
	}

	public function version(): string {
		return '3';
	}

	public function system_instruction(): string {
		return <<<'TXT'
You write very short names used on a website, for WCAG 2.2 (2.4.4 Link Purpose, 4.1.2 Name).
KIND "menu-item": the text of one menu entry; name the page it opens (1-4 words).
KIND "social-icon": the name screen readers read for an icon link; say where it leads (1-5 words).
KIND "menu-name": the name of a whole navigation menu, told apart from the other menus (1-3 words).
KIND "section-title": the title of a collapsible section or a tab, from the texts inside it, given in context_texts (1-5 words).
Use only the data given (address, page title, service, menu items). Never invent facts. If the data does not say where it leads, return an empty name and say why in reason; never answer with a vague word such as Continue, More or Link. Write the name in the language of context_texts (the words around it); use TARGET LANGUAGE only if their language is unclear. Do not repeat the name of another menu or menu item. No quotes, no trailing period. JSON only.
TXT;
	}

	public function schema(): ?array {
		return array(
			'type'       => 'object',
			'properties' => array(
				'name'   => array( 'type' => 'string' ),
				'reason' => array( 'type' => 'string' ),
			),
			'required'   => array( 'name', 'reason' ),
		);
	}

	public function prepare( array $input ) {
		$kind = (string) ( $input['kind'] ?? '' );
		if ( ! in_array( $kind, array( 'menu-item', 'social-icon', 'menu-name', 'section-title' ), true ) ) {
			return new WP_Error( 'bears_no_items', 'Unknown kind', array( 'status' => 400 ) );
		}
		$href  = esc_url_raw( (string) ( $input['href'] ?? '' ) );
		$short = static function ( $list ) {
			return array_values(
				array_map(
					static function ( $value ) {
						return Short_Name_Task::short( $value );
					},
					array_slice( (array) $list, 0, 30 )
				)
			);
		};
		$data = array_filter(
			array(
				'current_text'        => self::short( $input['current'] ?? '' ),
				'href'                => $href,
				'internal_page_title' => self::internal_title( $href ),
				'service'             => self::text( $input['service'] ?? '', 40 ),
				'items_of_this_menu'  => $short( $input['items'] ?? array() ),
				'others_on_the_page'  => $short( $input['others'] ?? array() ),
				'context_texts'       => $short( $input['context'] ?? array() ),
			)
		);
		$lang = self::lang( $input['lang'] ?? '' );
		return array(
			'prompt' => "KIND: {$kind}\nTARGET LANGUAGE: " . ( $lang ? self::lang_label( $lang ) : 'the language of the data' )
				. self::explanation_line( $input, 'name' ) . "\n\n<data>\n" . self::to_prompt_json( $data ) . "\n</data>",
			'files'  => array(),
		);
	}

	public static function short( $value ): string {
		return self::text( $value, 200 );
	}

	public function validate( array $output, array $input ) {
		$name = rtrim( self::clean_suggestion( $output['name'] ?? '', 80 ), '.' );
		return array(
			'name'   => $name,
			'reason' => self::text( $output['reason'] ?? '', 300 ),
		);
	}
}
