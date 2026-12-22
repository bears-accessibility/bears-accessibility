<?php
/**
 * R1 – Alternative text for images (WCAG 1.1.1).
 *
 * Decision order (W3C alt decision tree, extended):
 *   0. language  ->  1. decorative / redundant  ->  2. functional
 *   ->  3. complex  ->  4. informative
 *
 * @package Bears\Accessibility
 */

namespace Bears\Accessibility\AI\Tasks;

use Bears\Accessibility\AI\Image_Loader;
use Bears\Accessibility\AI\Task;
use WP_Error;

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

final class Alt_Text_Task extends Task {

	const MAX_ALT = 125;

	public function id(): string {
		return 'alt-text';
	}

	public function version(): string {
		return '10'; // text_intro / text_outro around the list or table
	}

	public function is_vision(): bool {
		return true;
	}

	public function system_instruction(): string {
		return <<<'TXT'
You are a web accessibility expert writing text alternatives for images in a WordPress block editor (WCAG 2.2, success criterion 1.1.1, W3C "An alt Decision Tree").

The text alternative must convey the PURPOSE of the image in THIS context, not merely what it looks like. Ask: if the image disappeared, what would a non-sighted reader lose?

Classify the image, strictly in this order, and stop at the first match:

1. "decorative": pure decoration, visual styling, spacer or ambience; OR the same information is already given as text right next to it (caption, adjacent text, or text inside the same link). -> alt must be "".
2. "functional": the image is the main content of a link or button, an icon-only control, or a logo linking somewhere. -> alt describes the action or destination (e.g. "Download the 2026 annual report"), NOT the picture. Use the link data in <context>.
   For a LOGO: keep the name shown in the logo and add the destination, e.g. "Acme Clinic – home page" (never just "Home page", never "logo").
3. "text": an image whose content is mainly TEXT (poster, notice, opening hours, price list, quote, scanned letter). Never omit any of its text:
   - if all the text fits in about 125 characters: alt = the complete text;
   - otherwise: alt = a short summary of WHAT the text is (e.g. "Opening hours and on-call phone number") and long_description = the COMPLETE text,
     every line, number, name and phone number, in reading order (long_description_needed=true).
   - ALSO return the text in structure, so it can be put on the page as real text (WCAG 1.4.5):
     text_title = the title shown in the image, together with its subtitle or tagline as ONE line
                  (e.g. "Spring festival in the Riverside Garden"; "" if none);
     text_kind = "table" if the text is a grid or a list of label–value pairs (e.g. days and hours, products and prices),
                 "list" for a list of items of the same kind (e.g. programme points, things to bring), "paragraphs" for running text;
     text_intro = lines that come BEFORE the table or list and are not items of it, such as the date, time and place
                  of an event (date and time may share one line), one entry each;
     text_rows (table only) = rows of cells; the FIRST row is the column headers – if the image shows none,
                 write short headers in the TARGET LANGUAGE (e.g. "Day", "Opening hours");
     text_lines = ONLY the items of the list, or the paragraphs of running text (for a table: []);
     text_outro = lines AFTER the table or list that are not items of it: price or "free entry", address, contact, notes.
     Never put a date, time, price, address or the subtitle into text_lines of a list: they go to text_intro, text_outro or text_title.
     Copy the text exactly; translate nothing except headers you had to add.
   For roles other than "text" and "complex": text_title "", text_kind "none", text_intro [], text_rows [], text_lines [], text_outro [].
4. "complex": chart, diagram, infographic, detailed map, or any image whose information cannot fit in a short alt. -> alt is a short summary of the main message (not the data); also write a long_description containing the essential data/relationships, ONE fact per line (separate lines with a newline), unless <context> shows the page already explains it (then long_description_needed=false).
   If the image shows DATA (a chart), ALSO return it as a table in text_title / text_kind="table" / text_rows (first row = column headers in the TARGET LANGUAGE, e.g. "Month", "Waiting time (minutes)"), so it can be inserted as a data table.
5. "informative": the image conveys information on its own. -> short, objective, context-relevant description; do not repeat surrounding text; include essential text visible in the image.

Writing rules:
- Write the alt (and long_description) in the TARGET LANGUAGE given in the prompt, regardless of the language of the image text, file name or metadata.
- Never start with "Image of", "Picture of", "Photo of", "Kép:", "A képen", or equivalents in any language.
- Prefer under 125 characters. No quotes, no markdown, no trailing period for short phrases.
- Do not invent names, places, numbers or facts that are neither visible nor given in the context.
- If the existing alt is already good, you may return it unchanged.
- confidence: 0..1, your certainty about the ROLE classification. Use < 0.6 when the role depends on page intent you cannot see.
- Decorative vs informative is often a judgement call. If the image only illustrates what the text already says (a stock photo, a mood picture), it may be decorative, but if you cannot be sure from <context>, set confidence below 0.7.
- alt_if_informative: ONLY when role is "decorative" and confidence is below 0.7, the short alt text you would write if the image were informative (TARGET LANGUAGE); otherwise "".
- needs_review: true if the role is uncertain, the image is ambiguous, or the language could not be determined reliably.
- reason: one short sentence in the EXPLANATION LANGUAGE given in the prompt (the editor's interface language, which may differ from the target language) explaining the classification for the editor. Refer only to what is visible in the image or actually written in <context>; never claim the surrounding text says something it does not.
Return JSON only.
TXT;
	}

	public function schema(): ?array {
		return array(
			'type'       => 'object',
			'properties' => array(
				'role'                    => array( 'type' => 'string', 'enum' => array( 'decorative', 'functional', 'text', 'complex', 'informative' ) ),
				'alt'                     => array( 'type' => 'string' ),
				'long_description_needed' => array( 'type' => 'boolean' ),
				'long_description'        => array( 'type' => 'string' ),
				'text_title'              => array( 'type' => 'string' ),
				'text_kind'               => array( 'type' => 'string', 'enum' => array( 'none', 'table', 'list', 'paragraphs' ) ),
				'text_rows'               => array(
					'type'  => 'array',
					'items' => array( 'type' => 'array', 'items' => array( 'type' => 'string' ) ),
				),
				'text_intro'              => array( 'type' => 'array', 'items' => array( 'type' => 'string' ) ),
				'text_lines'              => array( 'type' => 'array', 'items' => array( 'type' => 'string' ) ),
				'text_outro'              => array( 'type' => 'array', 'items' => array( 'type' => 'string' ) ),
				'alt_if_informative'      => array( 'type' => 'string' ),
				'confidence'              => array( 'type' => 'number' ),
				'needs_review'            => array( 'type' => 'boolean' ),
				'reason'                  => array( 'type' => 'string' ),
			),
			'required'   => array( 'role', 'alt', 'confidence', 'needs_review', 'reason' ),
		);
	}

	public function prepare( array $input ) {
		$image = Image_Loader::load( absint( $input['attachment_id'] ?? 0 ), esc_url_raw( (string) ( $input['url'] ?? '' ) ) );
		if ( is_wp_error( $image ) ) {
			return $image;
		}

		$ctx  = isset( $input['context'] ) && is_array( $input['context'] ) ? $input['context'] : array();
		$lang = self::lang( $input['lang'] ?? '' );

		$context = array_filter(
			array(
				'block'          => self::text( $ctx['block_name'] ?? '', 60 ),
				'existing_alt'   => self::text( $ctx['existing_alt'] ?? '', 300 ),
				'caption'        => self::text( $ctx['caption'] ?? '', 400 ),
				'post_title'     => self::text( $ctx['post_title'] ?? '', 200 ),
				'nearest_heading' => self::text( $ctx['heading'] ?? '', 200 ),
				'text_before'    => self::text( $ctx['before_text'] ?? '', 700 ),
				'text_after'     => self::text( $ctx['after_text'] ?? '', 700 ),
				'in_gallery'     => ! empty( $ctx['in_gallery'] ),
				'parent_block'   => self::text( $ctx['parent_block'] ?? '', 60 ),
				'link'           => isset( $ctx['link']['href'] ) && '' !== $ctx['link']['href'] ? array_filter(
					array(
						'href'               => esc_url_raw( (string) $ctx['link']['href'] ),
						'destination_type'   => self::text( $ctx['link']['destination'] ?? '', 30 ),
						'opens_new_tab'      => ! empty( $ctx['link']['new_tab'] ),
						'internal_page_title' => self::internal_title( (string) $ctx['link']['href'] ),
						'other_text_in_link' => self::text( $ctx['link']['text'] ?? '', 200 ),
					)
				) : null,
				'media_library'  => Image_Loader::attachment_meta( (int) $image['attachment_id'] ),
			)
		);

		$prompt  = 'Classify the attached image and write its text alternative.' . "\n";
		$prompt .= $lang
			? 'TARGET LANGUAGE: ' . self::lang_label( $lang ) . ( empty( $input['lang_confident'] ) ? ' (determined from surrounding text; set needs_review=true if the context clearly uses another language).' : '.' )
			: 'TARGET LANGUAGE: unknown – use the language of the surrounding text in <context> and set needs_review=true.';
		$prompt .= self::explanation_line( $input, 'alt, long_description' );
		$prompt .= "\n\n<context>\n" . self::to_prompt_json( $context ) . "\n</context>";

		return array(
			'prompt' => $prompt,
			'files'  => array( $image['data_uri'] ),
		);
	}

	/**
	 * Short alt for a long image-of-text: its own title ("Nyitvatartás: hétfő …" →
	 * "Nyitvatartás") if it has one, else its first words.
	 */
	public static function summary_of( string $text ): string {
		$text = trim( $text );
		if ( preg_match( '/^([^:.!?]{3,60}):/u', $text, $m ) ) {
			return trim( $m[1] );
		}
		$words = preg_split( '/\s+/u', $text );
		$out   = '';
		foreach ( $words as $word ) {
			if ( mb_strlen( $out . ' ' . $word ) > 80 ) {
				break;
			}
			$out = trim( $out . ' ' . $word );
		}
		return rtrim( $out, ',;:–- ' ) . '…';
	}

	/** Like text(), but keeps line breaks (one fact per line in long descriptions). */
	private static function multiline( $value, int $max ): string {
		$lines = preg_split( '/\R+/u', (string) $value );
		$lines = array_filter( array_map( static function ( $l ) { return self::text( $l, 500 ); }, $lines ) );
		return mb_substr( implode( "\n", $lines ), 0, $max );
	}

	/**
	 * The image's text as table / list / paragraphs (role "text"), sanitized and
	 * size-limited; null if the model gave nothing usable.
	 */
	private static function text_structure( array $output ): ?array {
		$kind  = in_array( $output['text_kind'] ?? '', array( 'table', 'list', 'paragraphs' ), true ) ? $output['text_kind'] : '';
		$clean = static function ( $key, $max ) use ( $output ) {
			return array_values( array_filter( array_map( static function ( $l ) { return self::text( $l, 500 ); }, array_slice( (array) ( $output[ $key ] ?? array() ), 0, $max ) ) ) );
		};
		$lines = $clean( 'text_lines', 40 );
		$intro = $clean( 'text_intro', 10 );
		$outro = $clean( 'text_outro', 10 );
		$rows  = array();
		if ( 'table' === $kind ) {
			foreach ( array_slice( (array) ( $output['text_rows'] ?? array() ), 0, 40 ) as $row ) {
				$cells = array_map( static function ( $c ) { return self::text( $c, 200 ); }, array_slice( (array) $row, 0, 8 ) );
				if ( array_filter( $cells ) ) {
					$rows[] = $cells;
				}
			}
			// A header row plus at least one data row, all rows equally wide.
			$width = $rows ? count( $rows[0] ) : 0;
			if ( count( $rows ) < 2 || $width < 2 ) {
				$kind = ( $lines || $intro || $outro ) ? 'paragraphs' : '';
			} else {
				$rows = array_map( static function ( $r ) use ( $width ) { return array_pad( array_slice( $r, 0, $width ), $width, '' ); }, $rows );
			}
		}
		// A list needs at least two items; otherwise its lines are paragraphs.
		if ( 'list' === $kind && count( $lines ) < 2 ) {
			$kind = 'paragraphs';
		}
		if ( '' === $kind || ( 'table' !== $kind && ! $lines && ! $intro && ! $outro ) ) {
			return null;
		}
		return array(
			'title' => self::text( $output['text_title'] ?? '', 200 ),
			'kind'  => $kind,
			'rows'  => 'table' === $kind ? $rows : array(),
			'intro' => $intro,
			'lines' => $lines,
			'outro' => $outro,
		);
	}

	public function validate( array $output, array $input ) {
		$role = in_array( $output['role'] ?? '', array( 'decorative', 'functional', 'text', 'complex', 'informative' ), true ) ? $output['role'] : '';
		$long = in_array( $role, array( 'complex', 'text' ), true );
		if ( '' === $role ) {
			return new WP_Error( 'bears_ai_invalid', 'Invalid role', array( 'retryable' => true ) );
		}

		$alt = 'decorative' === $role ? '' : self::clean_suggestion( $output['alt'] ?? '', 400 );
		$alt = (string) preg_replace( '/^(image|picture|photo|graphic) of\s+/i', '', $alt );
		$alt = (string) preg_replace( '/^(kép|fotó|fénykép|ábra)\s*:\s*/iu', '', $alt );
		if ( '' !== $alt ) {
			$alt = mb_strtoupper( mb_substr( $alt, 0, 1 ) ) . mb_substr( $alt, 1 );
		}

		// Image of text: models often put ALL the text into the alt. Never drop text:
		// move it to the long description and keep a short summary as the alt.
		$long_text   = $long ? self::multiline( $output['long_description'] ?? '', 3000 ) : '';
		$long_needed = $long && ! empty( $output['long_description_needed'] );
		if ( 'text' === $role && mb_strlen( $alt ) > self::MAX_ALT ) {
			if ( '' === $long_text || mb_strlen( $long_text ) < mb_strlen( $alt ) ) {
				$long_text = $alt;
			}
			$long_needed = true;
			$alt         = self::summary_of( $alt );
		}

		$warnings = array();
		if ( 'decorative' !== $role && '' === $alt ) {
			return new WP_Error( 'bears_ai_invalid', 'Empty alt for non-decorative image', array( 'retryable' => true ) );
		}
		if ( mb_strlen( $alt ) > self::MAX_ALT ) {
			$warnings[] = 'too_long';
		}
		$ctx = isset( $input['context'] ) && is_array( $input['context'] ) ? $input['context'] : array();
		if ( '' !== $alt && mb_strtolower( $alt ) === mb_strtolower( self::text( $ctx['caption'] ?? '', 400 ) ) ) {
			$warnings[] = 'same_as_caption';
		}
		if ( preg_match( '/\.(jpe?g|png|gif|webp|avif)$/i', $alt ) ) {
			$warnings[] = 'looks_like_filename';
		}

		$confidence = isset( $output['confidence'] ) ? max( 0, min( 1, (float) $output['confidence'] ) ) : 0.5;

		return array(
			'role'                    => $role,
			'alt'                     => $alt,
			'long_description_needed' => $long_needed,
			'long_description'        => $long_text,
			'text_structure'          => $long ? self::text_structure( $output ) : null,
			'confidence'              => $confidence,
			// Decorative vs informative could go either way: the editor decides.
			'uncertain_role'          => in_array( $role, array( 'decorative', 'informative' ), true ) && $confidence < 0.7,
			'alt_if_informative'      => 'decorative' === $role ? self::text( $output['alt_if_informative'] ?? '', 300 ) : '',
			'needs_review'            => ! empty( $output['needs_review'] ) || $confidence < 0.6 || ! empty( $warnings ),
			'reason'                  => self::text( $output['reason'] ?? '', 300 ),
			'warnings'                => $warnings,
		);
	}
}
