<?php
/**
 * On-demand AI tasks of the 1.4 rules (one item at a time, all optional):
 *  - header-cells      (EmptyHeaderCell: header text from the column values)
 *  - page-title        (PageTitle: a title from the content)
 *  - section-headings  (SectionHeadings: where headings belong and what they say)
 *  - abbreviation      (Abbreviations: the full form of an abbreviation)
 *  - sensory-rewrite   (SensoryInstructions: the sentence without color/position-only cues)
 *  - simplify          (ReadingLevel: a simpler version of a paragraph)
 *  - transcript        (AudioTranscript: a draft transcript of a Media Library recording)
 *
 * Everything inserted into the page is written in the language of the page
 * content (TARGET LANGUAGE), never in the editor's interface language.
 *
 * @package Bears\Accessibility
 */

namespace Bears\Accessibility\AI\Tasks;

use Bears\Accessibility\AI\Task;
use WP_Error;

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

/**
 * A short plain-language summary to put above a text that may not be changed
 * (an official decision, a rule): WCAG 3.1.5 accepts a supplemental version.
 */
final class Plain_Summary_Task extends Task {
	use Target_Language;

	const LONGEST = 10000;

	public function id(): string {
		return 'plain-summary';
	}

	public function version(): string {
		return '2'; // long paragraphs are read whole
	}

	public function system_instruction(): string {
		return 'You write a short plain-language summary (WCAG 3.1.5) of a paragraph that stays unchanged on the page. One or two short sentences, at most 40 words, everyday words, the most important facts first (what changes, for whom, numbers, dates, deadlines). Keep every number and date you mention exactly; add nothing that is not in the paragraph. Same language (TARGET LANGUAGE). Start with the target language\'s usual phrase for "In short:". Keep the form of address the page uses (PAGE), or address no one. Plain text, no markdown. JSON only.';
	}

	public function schema(): ?array {
		return array(
			'type'       => 'object',
			'properties' => array(
				'text' => array( 'type' => 'string' ),
			),
			'required'   => array( 'text' ),
		);
	}

	public function prepare( array $input ) {
		$text = self::text( $input['text'] ?? '', self::LONGEST + 1 );
		if ( '' === $text ) {
			return new WP_Error( 'bears_no_items', 'Empty text', array( 'status' => 400 ) );
		}
		if ( mb_strlen( $text ) > self::LONGEST ) {
			return self::too_long();
		}
		$page = self::text( $input['page'] ?? '', 1500 );
		return array(
			'prompt' => self::target_line( $input, 'the language of the paragraph' ) . "\n\nPARAGRAPH:\n" . $text
				. ( '' !== $page ? "\n\nPAGE (other text of the page, only to see how it addresses the reader):\n" . $page : '' ),
			'files'  => array(),
		);
	}

	public function validate( array $output, array $input ) {
		$text = trim( self::text( $output['text'] ?? '', 600 ), " \t\n\r\0\x0B\"'„”“«»`*" );
		if ( '' === $text ) {
			return self::invalid( 'Empty' );
		}
		// Numbers in the summary must come from the paragraph.
		$source = (string) preg_replace( '/(?<=\d)[\s.,\x{00A0}\x{202F}]+(?=\d)/u', '', (string) ( $input['text'] ?? '' ) );
		preg_match_all( '/\d+/', (string) preg_replace( '/(?<=\d)[\s.,\x{00A0}\x{202F}]+(?=\d)/u', '', $text ), $m );
		foreach ( array_unique( $m[0] ) as $number ) {
			if ( false === strpos( $source, $number ) ) {
				return self::invalid( 'A number was invented' );
			}
		}
		return array( 'text' => $text );
	}
}

/** Shared prompt start: the target language line. */
trait Target_Language {
	/** A text must be read whole, or not at all: a cut one loses content. */
	protected static function too_long() {
		return new WP_Error( 'bears_too_long', __( 'This text is too long for the AI. Split it into shorter parts first.', 'bears-accessibility' ), array( 'status' => 400 ) );
	}
	protected static function target_line( array $input, string $fallback ): string {
		$lang = self::lang( $input['lang'] ?? '' );
		return 'TARGET LANGUAGE: ' . ( $lang ? self::lang_label( $lang ) : $fallback );
	}

	protected static function invalid( string $why ) {
		return new WP_Error( 'bears_ai_invalid', $why, array( 'retryable' => true ) );
	}
}

final class Header_Cells_Task extends Task {
	use Target_Language;

	public function id(): string {
		return 'header-cells';
	}

	public function system_instruction(): string {
		return 'You name empty header cells of a data table (WCAG 1.3.1). For each cell you get the values of the column (or row) it labels. Write a short header (1–3 words, no trailing period) that says what the values are, in the TARGET LANGUAGE, consistent with the other headers. Do not invent units or facts not visible in the values. JSON only.';
	}

	public function schema(): ?array {
		return array(
			'type'       => 'object',
			'properties' => array(
				'labels' => array(
					'type'  => 'array',
					'items' => array(
						'type'       => 'object',
						'properties' => array(
							'id'    => array( 'type' => 'integer' ),
							'label' => array( 'type' => 'string' ),
						),
						'required'   => array( 'id', 'label' ),
					),
				),
			),
			'required'   => array( 'labels' ),
		);
	}

	public function prepare( array $input ) {
		$cells = array();
		foreach ( array_slice( (array) ( $input['cells'] ?? array() ), 0, 12 ) as $cell ) {
			$cells[] = array(
				'id'      => (int) ( $cell['id'] ?? 0 ),
				'labels'  => ( 'row' === ( $cell['kind'] ?? '' ) ) ? 'a row' : 'a column',
				'values'  => array_map(
					function ( $v ) {
						return self::text( $v, 80 );
					},
					array_slice( (array) ( $cell['samples'] ?? array() ), 0, 5 )
				),
			);
		}
		if ( ! $cells ) {
			return new WP_Error( 'bears_no_items', 'No cells', array( 'status' => 400 ) );
		}
		$headers = array_map(
			function ( $v ) {
				return self::text( $v, 60 );
			},
			array_slice( (array) ( $input['headers'] ?? array() ), 0, 12 )
		);
		return array(
			'prompt' => self::target_line( $input, 'the language of the table' )
				. "\nNEAREST HEADING: " . self::text( $input['heading'] ?? '', 200 )
				. "\nEXISTING HEADERS (empty = to be named): " . self::to_prompt_json( $headers )
				. "\n\nEMPTY HEADER CELLS:\n" . self::to_prompt_json( $cells ),
			'files'  => array(),
		);
	}

	public function validate( array $output, array $input ) {
		$labels = array();
		foreach ( (array) ( $output['labels'] ?? array() ) as $item ) {
			$label = rtrim( self::clean_suggestion( $item['label'] ?? '', 60 ), '.' );
			if ( '' !== $label && isset( $item['id'] ) ) {
				$labels[] = array(
					'id'    => (int) $item['id'],
					'label' => $label,
				);
			}
		}
		return $labels ? array( 'labels' => $labels ) : self::invalid( 'No labels' );
	}
}

final class Page_Title_Task extends Task {
	use Target_Language;

	public function id(): string {
		return 'page-title';
	}

	public function system_instruction(): string {
		return 'You write the title of a web page (WCAG 2.4.2): short (ideally 3–8 words, under 65 characters), specific to this page\'s topic, in the TARGET LANGUAGE, no quotes, no trailing period, no site name. Base it only on the given content. JSON only.';
	}

	public function schema(): ?array {
		return array(
			'type'       => 'object',
			'properties' => array(
				'title' => array( 'type' => 'string' ),
			),
			'required'   => array( 'title' ),
		);
	}

	public function prepare( array $input ) {
		$text = self::text( $input['text'] ?? '', 2500 );
		if ( '' === $text ) {
			return new WP_Error( 'bears_no_items', 'Empty page', array( 'status' => 400 ) );
		}
		return array(
			'prompt' => self::target_line( $input, 'the language of the content' )
				. "\nCURRENT TITLE: " . self::text( $input['current'] ?? '', 200 )
				. "\n\nPAGE CONTENT:\n" . $text,
			'files'  => array(),
		);
	}

	public function validate( array $output, array $input ) {
		$title = rtrim( self::clean_suggestion( $output['title'] ?? '', 120 ), '.' );
		return '' === $title ? self::invalid( 'Empty' ) : array( 'title' => $title );
	}
}

final class Section_Headings_Task extends Task {
	use Target_Language;

	public function id(): string {
		return 'section-headings';
	}

	public function system_instruction(): string {
		return 'You structure a long text with headings (WCAG 1.3.1, 2.4.10). You get numbered paragraphs. Propose 1–4 headings: each goes BEFORE a paragraph where a new topic starts (never before paragraph 0) and names that topic in 2–6 words, in the TARGET LANGUAGE, no trailing period. Use only topics that are in the text. JSON only.';
	}

	public function schema(): ?array {
		return array(
			'type'       => 'object',
			'properties' => array(
				'headings' => array(
					'type'  => 'array',
					'items' => array(
						'type'       => 'object',
						'properties' => array(
							'before' => array( 'type' => 'integer' ),
							'text'   => array( 'type' => 'string' ),
						),
						'required'   => array( 'before', 'text' ),
					),
				),
			),
			'required'   => array( 'headings' ),
		);
	}

	public function prepare( array $input ) {
		$paragraphs = array();
		foreach ( array_slice( (array) ( $input['paragraphs'] ?? array() ), 0, 40 ) as $p ) {
			$paragraphs[] = array(
				'id'   => (int) ( $p['id'] ?? 0 ),
				'text' => self::text( $p['text'] ?? '', 400 ),
			);
		}
		if ( count( $paragraphs ) < 2 ) {
			return new WP_Error( 'bears_no_items', 'Too short', array( 'status' => 400 ) );
		}
		return array(
			'prompt' => self::target_line( $input, 'the language of the text' )
				. "\n\nPARAGRAPHS:\n" . self::to_prompt_json( $paragraphs ),
			'files'  => array(),
		);
	}

	public function validate( array $output, array $input ) {
		$count    = count( (array) ( $input['paragraphs'] ?? array() ) );
		$headings = array();
		$seen     = array();
		foreach ( (array) ( $output['headings'] ?? array() ) as $h ) {
			$before = (int) ( $h['before'] ?? 0 );
			$text   = rtrim( self::clean_suggestion( $h['text'] ?? '', 80 ), '.' );
			if ( $before < 1 || $before >= $count || '' === $text || isset( $seen[ $before ] ) ) {
				continue;
			}
			$seen[ $before ] = true;
			$headings[]      = array(
				'before' => $before,
				'text'   => $text,
			);
		}
		return $headings ? array( 'headings' => array_slice( $headings, 0, 4 ) ) : self::invalid( 'No headings' );
	}
}

final class Abbreviation_Task extends Task {
	use Target_Language;

	public function id(): string {
		return 'abbreviation';
	}

	public function system_instruction(): string {
		return 'You expand an abbreviation (WCAG 3.1.4). Give its full form as used in this text, in the TARGET LANGUAGE (the official name if it is an organisation), without the abbreviation itself and without brackets. If the context does not make the meaning clear, give the most likely full form and set uncertain to true. JSON only.';
	}

	public function schema(): ?array {
		return array(
			'type'       => 'object',
			'properties' => array(
				'full'      => array( 'type' => 'string' ),
				'uncertain' => array( 'type' => 'boolean' ),
			),
			'required'   => array( 'full' ),
		);
	}

	public function prepare( array $input ) {
		$abbr = self::text( $input['abbreviation'] ?? '', 12 );
		if ( '' === $abbr ) {
			return new WP_Error( 'bears_no_items', 'No abbreviation', array( 'status' => 400 ) );
		}
		return array(
			'prompt' => self::target_line( $input, 'the language of the text' )
				. "\nABBREVIATION: {$abbr}"
				. "\nNEAREST HEADING: " . self::text( $input['heading'] ?? '', 200 )
				. "\nTEXT: " . self::text( $input['text'] ?? '', 800 ),
			'files'  => array(),
		);
	}

	public function validate( array $output, array $input ) {
		$abbr = self::text( $input['abbreviation'] ?? '', 12 );
		$full = rtrim( self::clean_suggestion( $output['full'] ?? '', 120 ), '.' );
		$full = trim( (string) preg_replace( '/\s*\(\s*' . preg_quote( $abbr, '/' ) . '\s*\)\s*$/u', '', $full ) );
		if ( '' === $full || 0 === strcasecmp( $full, $abbr ) ) {
			return self::invalid( 'Empty' );
		}
		return array(
			'full'      => $full,
			'uncertain' => ! empty( $output['uncertain'] ),
		);
	}
}

final class Sensory_Rewrite_Task extends Task {
	use Target_Language;

	public function id(): string {
		return 'sensory-rewrite';
	}

	public function version(): string {
		return '4'; // long sentences are read whole
	}

	public function system_instruction(): string {
		return 'A sentence of a web page points at something only by its color, shape, position or sound (WCAG 1.3.3), e.g. "Click the green button". Find the visible name or label of that thing from the sentence and the context (e.g. "Click the green button to register" -> "Register"). Return it as label: a few words, exactly as visitors would see it, in the TARGET LANGUAGE, without quotes. If the context does not make the name clear, return an empty label: never invent one. Also return sentence: the same sentence with the label added, keeping the color or position words and the tone (e.g. "Click the green Register button to register"); empty if there is no label. JSON only.';
	}

	public function schema(): ?array {
		return array(
			'type'       => 'object',
			'properties' => array(
				'label'    => array( 'type' => 'string' ),
				'sentence' => array( 'type' => 'string' ),
			),
			'required'   => array( 'label', 'sentence' ),
		);
	}

	public function prepare( array $input ) {
		$sentence = self::text( $input['sentence'] ?? '', 2001 );
		if ( '' === $sentence ) {
			return new WP_Error( 'bears_no_items', 'No sentence', array( 'status' => 400 ) );
		}
		if ( mb_strlen( $sentence ) > 2000 ) {
			return self::too_long();
		}
		return array(
			'prompt' => self::target_line( $input, 'the language of the sentence' )
				. "\nSENSORY PHRASE: " . self::text( $input['phrase'] ?? '', 120 )
				. "\nSENTENCE: {$sentence}"
				. "\nCONTEXT: " . self::text( $input['context'] ?? '', 800 ),
			'files'  => array(),
		);
	}

	public function validate( array $output, array $input ) {
		$label    = trim( self::clean_suggestion( $output['label'] ?? '', 60 ), " \t\n\r\0\x0B\"'„”“«».:" );
		$sentence = self::clean_suggestion( $output['sentence'] ?? '', 2400 );
		// A much shorter "rewrite" would drop words of the sentence.
		if ( mb_strlen( $sentence ) < 0.8 * mb_strlen( self::text( $input['sentence'] ?? '', 2000 ) ) ) {
			$sentence = '';
		}
		// A bracketed placeholder is not a name.
		if ( preg_match( '/[\[\]]/', $label . $sentence ) ) {
			$label    = '';
			$sentence = '';
		}
		return array(
			'label'    => $label,
			'sentence' => '' === $label ? '' : $sentence,
		);
	}
}

final class Simplify_Task extends Task {
	use Target_Language;

	const LONGEST = 10000;

	public function id(): string {
		return 'simplify';
	}

	public function version(): string {
		return '3'; // long paragraphs are read and returned whole
	}

	public function system_instruction(): string {
		return 'You rewrite a paragraph in plain language (WCAG 3.1.5): short sentences (one thought each, ideally under 20 words), everyday words, active voice, most important information first. Keep every fact, number, name and date; add nothing new. Same language (TARGET LANGUAGE). Keep the form of address: if the paragraph addresses the reader, use the same form (informal or formal, e.g. du/Sie, tu/vous, te/ön); if it addresses no one, use the form the rest of the page (PAGE) uses, and if the page addresses no one either, do not address the reader. Plain text, one paragraph, no lists, no markdown. JSON only.';
	}

	public function schema(): ?array {
		return array(
			'type'       => 'object',
			'properties' => array(
				'text' => array( 'type' => 'string' ),
			),
			'required'   => array( 'text' ),
		);
	}

	public function prepare( array $input ) {
		$text = self::text( $input['text'] ?? '', self::LONGEST + 1 );
		if ( '' === $text ) {
			return new WP_Error( 'bears_no_items', 'Empty text', array( 'status' => 400 ) );
		}
		if ( mb_strlen( $text ) > self::LONGEST ) {
			return self::too_long();
		}
		return array(
			'prompt' => self::target_line( $input, 'the language of the paragraph' ) . "\n\nPARAGRAPH:\n" . $text
				. ( '' !== ( $page = self::text( $input['page'] ?? '', 1500 ) ) ? "\n\nPAGE (other text of the page, only to see how it addresses the reader):\n" . $page : '' ),
			'files'  => array(),
		);
	}

	public function validate( array $output, array $input ) {
		$text = self::text( $output['text'] ?? '', 14001 );
		$text = trim( $text, " \t\n\r\0\x0B\"'„”“«»`*" );
		if ( '' === $text ) {
			return self::invalid( 'Empty' );
		}
		if ( mb_strlen( $text ) > 14000 ) {
			return self::invalid( 'Too long' );
		}
		// Every number of the original (dates, prices, counts) must survive.
		// Lenient on purpose: "2 500" may come back as "2500" or "2,500".
		$digits = (string) preg_replace( '/(?<=\d)[\s.,\x{00A0}\x{202F}]+(?=\d)/u', '', $text );
		preg_match_all( '/\d+/', (string) ( $input['text'] ?? '' ), $m );
		foreach ( array_unique( $m[0] ) as $number ) {
			if ( false === strpos( $digits, $number ) ) {
				return self::invalid( 'A number was lost' );
			}
		}
		return array( 'text' => $text );
	}
}

final class Transcript_Task extends Task {
	use Target_Language;

	/** Largest file sent (bytes) and longest recording (seconds). */
	const MAX_BYTES   = 20971520;
	const MAX_SECONDS = 900;

	/** MIME types the AI client knows, by WordPress' audio MIME types. */
	const MIME = array(
		'audio/mpeg'  => 'audio/mpeg',
		'audio/mp3'   => 'audio/mpeg',
		'audio/wav'   => 'audio/wav',
		'audio/x-wav' => 'audio/wav',
		'audio/ogg'   => 'audio/ogg',
		'audio/flac'  => 'audio/flac',
		'audio/x-m4a' => 'audio/m4a',
		'audio/m4a'   => 'audio/m4a',
		'audio/mp4'   => 'audio/m4a',
		'audio/aac'   => 'audio/aac',
	);

	public function id(): string {
		return 'transcript';
	}

	public function version(): string {
		return '3'; // German speaker labels
	}

	public function is_audio(): bool {
		return true;
	}

	public function system_instruction(): string {
		return 'You transcribe a recording for a web page, so that deaf visitors can read it (WCAG 1.2.1). Write down everything that is said, word for word, in the language that is spoken; write numbers as digits. Make one paragraph per speaker turn (and a new one when a long turn changes topic). For every paragraph give the speaker separately: their name if it is said in the recording, otherwise a numbered label in the TARGET LANGUAGE (English "Speaker 1", "Speaker 2"; Hungarian "1. beszélő", "2. beszélő"; German "Sprecher 1", "Sprecher 2"). Use the same label for the same voice throughout. Do not put the speaker into the text. Note important sounds other than speech briefly in square brackets in the TARGET LANGUAGE (e.g. music, laughter), and parts you cannot understand as [unclear] in the TARGET LANGUAGE. Do not summarise, correct or add anything. JSON only.';
	}

	public function schema(): ?array {
		return array(
			'type'       => 'object',
			'properties' => array(
				'paragraphs' => array(
					'type'  => 'array',
					'items' => array(
						'type'       => 'object',
						'properties' => array(
							'speaker' => array( 'type' => 'string' ),
							'text'    => array( 'type' => 'string' ),
						),
						'required'   => array( 'speaker', 'text' ),
					),
				),
			),
			'required'   => array( 'paragraphs' ),
		);
	}

	public function prepare( array $input ) {
		$id = (int) ( $input['attachment'] ?? 0 );
		if ( ! $id && ! empty( $input['src'] ) ) {
			$id = (int) attachment_url_to_postid( esc_url_raw( (string) $input['src'] ) );
		}
		$mime = $id ? (string) get_post_mime_type( $id ) : '';
		if ( ! $id || 0 !== strpos( $mime, 'audio/' ) ) {
			return new WP_Error(
				'bears_not_in_media',
				__( 'An AI transcript can only be made of an audio file in the Media Library.', 'bears-accessibility' ),
				array(
					'status'       => 400,
					'not_in_media' => true,
				)
			);
		}
		if ( ! current_user_can( 'read_post', $id ) ) {
			return new WP_Error( 'bears_forbidden', __( 'You cannot use this file.', 'bears-accessibility' ), array( 'status' => 403 ) );
		}
		if ( ! isset( self::MIME[ $mime ] ) ) {
			return new WP_Error(
				'bears_audio_format',
				__( 'This audio format cannot be sent to the AI. MP3, WAV, OGG, FLAC, M4A and AAC files work.', 'bears-accessibility' ),
				array( 'status' => 400 )
			);
		}
		$path   = get_attached_file( $id );
		$meta   = wp_get_attachment_metadata( $id );
		$length = (int) ( $meta['length'] ?? 0 );
		$size   = $path && file_exists( $path ) ? (int) filesize( $path ) : 0;
		if ( ! $size ) {
			return new WP_Error( 'bears_audio_missing', __( 'The audio file could not be read.', 'bears-accessibility' ), array( 'status' => 404 ) );
		}
		if ( $size > self::MAX_BYTES || $length > self::MAX_SECONDS ) {
			return new WP_Error(
				'bears_audio_too_long',
				__( 'This recording is too long for an AI transcript (at most about 15 minutes).', 'bears-accessibility' ),
				array(
					'status'   => 413,
					'too_long' => true,
				)
			);
		}
		$data = file_get_contents( $path ); // phpcs:ignore WordPress.WP.AlternativeFunctions.file_get_contents_file_get_contents
		if ( false === $data ) {
			return new WP_Error( 'bears_audio_missing', __( 'The audio file could not be read.', 'bears-accessibility' ), array( 'status' => 404 ) );
		}
		return array(
			'prompt' => self::target_line( $input, 'the language spoken in the recording' )
				. "\nTITLE OR CAPTION: " . self::text( $input['caption'] ?? '', 200 )
				. "\nNEAREST HEADING: " . self::text( $input['heading'] ?? '', 200 )
				. "\n\nTranscribe the attached recording.",
			'files'  => array( 'data:' . self::MIME[ $mime ] . ';base64,' . base64_encode( $data ) ), // phpcs:ignore WordPress.PHP.DiscouragedPHPFunctions.obfuscation_base64_encode
		);
	}

	public function validate( array $output, array $input ) {
		$items    = array();
		$speakers = array();
		$total    = 0;
		foreach ( (array) ( $output['paragraphs'] ?? array() ) as $paragraph ) {
			// Older answers may give plain strings.
			$raw     = is_array( $paragraph ) ? ( $paragraph['text'] ?? '' ) : $paragraph;
			$speaker = is_array( $paragraph ) ? self::clean_speaker( $paragraph['speaker'] ?? '' ) : '';
			// Markdown emphasis ("**Anna:**") is not wanted.
			$text = trim( (string) preg_replace( '/\*\*|__/', '', self::text( $raw, 4000 ) ), " \t\n\r\0\x0B\"`*" );
			if ( '' === $text ) {
				continue;
			}
			$total += mb_strlen( $text );
			if ( $total > 60000 ) {
				break;
			}
			if ( '' !== $speaker ) {
				// The same voice keeps the spelling it was first given ("anna" → "Anna").
				$key     = mb_strtolower( $speaker );
				$speaker = $speakers[ $key ] ?? $speaker;
				$speakers[ $key ] = $speaker;
			}
			$items[] = array( $speaker, $text );
		}
		if ( ! $items ) {
			return self::invalid( 'Empty transcript' );
		}
		// One voice: no labels. Several: "Name: text" (the editor makes the name bold).
		$labelled = count( $speakers ) > 1;
		return array(
			'paragraphs' => array_map(
				static function ( $item ) use ( $labelled ) {
					return $labelled && '' !== $item[0] ? $item[0] . ': ' . $item[1] : $item[1];
				},
				$items
			),
			'speakers'   => $labelled ? count( $speakers ) : 1,
		);
	}

	/** "**Anna:**" / "Speaker 1 -" → "Anna" / "Speaker 1" (short, no punctuation at the end). */
	private static function clean_speaker( $value ): string {
		$value = trim( (string) preg_replace( '/\*\*|__/', '', self::text( $value, 60 ) ) );
		return trim( $value, " \t:–-—.," );
	}
}
