<?php
/**
 * R2 – Link purpose (WCAG 2.4.4 AA, 2.4.9 AAA).
 *
 * BATCH task: the editor pre-filters links locally (generic phrases, URL as
 * text, duplicates, very short texts) and sends ONLY those candidates, all of
 * them in ONE request. Detection verdict and suggestion come back together.
 *
 * @package Bears\Accessibility
 */

namespace Bears\Accessibility\AI\Tasks;


if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

final class Link_Audit_Task extends Audit_Task {

	/** Longest paragraph context and rewritten sentence (characters). */
	const MAX_CONTEXT = 1600;

	public function id(): string {
		return 'audit-links';
	}

	public function version(): string {
		return '11';
	}

	public function system_instruction(): string {
		return <<<'TXT'
You review link texts in a web page for WCAG 2.2 success criterion 2.4.4 (Link Purpose, In Context) and 2.4.9 (Link Purpose, Link Only).

For each link you receive its text, destination (href, internal page title if known), the paragraph it is in with the link marked as [[link text]], the nearest heading, and a local pre-check hint.
"⏎" in a paragraph marks a line break: a sentence never continues across it, and "⏎" never appears in your answer.

Verdicts:
- "ok": the link text alone (or with its sentence) makes the destination/action clear. Do NOT report these.
- "improve": understandable from the surrounding sentence (passes 2.4.4) but the text alone is vague ("click here", "more", "here", a bare URL...), so it fails in link lists (2.4.9).
- "fail": the purpose cannot be determined even with the sentence (fails 2.4.4), or the text is empty, or several links share the same text but go to different destinations.

For "improve"/"fail" choose ONE fix:
- "relink": the words OUTSIDE the link already describe the destination, AND the sentence still reads well when the [[link text]] is simply deleted
  (typical: a trailing "Read more" / "Bővebben" after a sentence that names the topic).
  anchor = those words, copied EXACTLY (character by character) from the paragraph outside the [[ ]]; the shortest phrase that names the destination
  (e.g. "Januártól változik a rendelési idő"). suggestion = "".
- "rewrite": replacing the link text alone cannot give a natural sentence without repeating words (e.g. "For booking details [[click here]]."):
  rewrite = ONLY the sentence that contains the link, minimally rewritten, in the TARGET LANGUAGE, with the new link text marked as [[...]] exactly once;
  keep every fact and the author's wording as far as possible; never add facts (e.g. "[[Az időpontfoglalás részletei]] a foglalási oldalon olvashatók.").
  The old generic link text ("click here", "kattints ide"...) must NOT remain anywhere in the sentence.
  [[ ]] must enclose whole words: never put a suffix outside the brackets (wrong: "[[részletei]]ért").
  suggestion = "", anchor = "".
- "replace": otherwise. suggestion = new link text that replaces [[link text]] in place:
  - in the TARGET LANGUAGE given in the prompt (the language of the page);
  - describes the destination or action ("Download the 2026 annual report (PDF)", "Opening hours of the clinic");
  - short: ideally 2–8 words; never "click here", "link", "read more" alone;
  - only facts present in the item data; never invent;
  - the whole paragraph must read naturally after the replacement (keep grammatical case/suffixes for agglutinative languages such as Hungarian);
  - NEVER repeat words (or inflected forms / compounds of words) that are already outside the link. Wrong: "Az időpontfoglalás részleteiért [[időpontfoglalás részleteiért]]."
    Right: "Az időpontfoglalás részleteiért [[látogass el a foglalási oldalra]]." anchor = "".
Before answering, check every word of a "replace" suggestion against the paragraph: if the word or its stem already occurs outside [[ ]], choose "relink" or "rewrite" instead.
Items with hint "menu" are entries of a navigation menu, not links in a sentence. A short name of the destination page ("News", "Contact", "Opening hours") is "ok". Report one only if the name does not tell which page it opens; the fix is then always "replace" with a short menu name (1-4 words) in the language of the other menu items. If the destination is unknown, leave the suggestion empty; never suggest a vague word.
Never propose any text listed in "rejected_before" again.
If an item has "required_fix", you MUST use exactly that fix for it.
The "reason" field (one short sentence for the editor) is written in the EXPLANATION LANGUAGE given in the prompt; suggestion and anchor are always in the TARGET LANGUAGE (anchor is copied from the page).
Return ONLY items with verdict "improve" or "fail". JSON only.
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
							'id'         => array( 'type' => 'string' ),
							'verdict'    => array( 'type' => 'string', 'enum' => array( 'improve', 'fail' ) ),
							'fix'        => array( 'type' => 'string', 'enum' => array( 'replace', 'relink', 'rewrite' ) ),
							'anchor'     => array( 'type' => 'string' ),
							'rewrite'    => array( 'type' => 'string' ),
							'suggestion' => array( 'type' => 'string' ),
							'reason'     => array( 'type' => 'string' ),
						),
						'required'   => array( 'id', 'verdict', 'fix', 'anchor', 'rewrite', 'suggestion', 'reason' ),
					),
				),
			),
			'required'   => array( 'items' ),
		);
	}

	public function prepare( array $input ) {
		$items = array();
		foreach ( self::items( $input, $this->max_items() ) as $item ) {
			$href    = esc_url_raw( (string) ( $item['href'] ?? '' ) );
			$items[] = array_filter(
				array(
					'id'                  => self::text( $item['id'] ?? '', 120 ),
					'text'                => self::text( $item['text'] ?? '', 200 ),
					'href'                => $href,
					'internal_page_title' => self::internal_title( $href ),
					'title_attr'          => self::text( $item['title'] ?? '', 200 ),
					'aria_label'          => self::text( $item['aria_label'] ?? '', 200 ),
					'sentence'            => self::text( $item['sentence'] ?? '', self::MAX_CONTEXT ),
					'heading'             => self::text( $item['heading'] ?? '', 200 ),
					'hint'                => self::text( $item['hint'] ?? '', 40 ),
					'required_fix'        => in_array( $item['force_fix'] ?? '', array( 'rewrite', 'relink' ), true ) ? $item['force_fix'] : '',
					'rejected_before'     => array_values(
						array_filter(
							array_map(
								static function ( $v ) {
									return Link_Audit_Task::text( $v, 120 );
								},
								array_slice( (array) ( $item['avoid'] ?? array() ), 0, 5 )
							)
						)
					),
				)
			);
		}
		if ( ! $items ) {
			return $this->no_items();
		}
		$lang = self::lang( $input['lang'] ?? '' );

		return array(
			'prompt' => 'TARGET LANGUAGE: ' . ( $lang ? self::lang_label( $lang ) : 'the language of each sentence' ) . self::explanation_line( $input, 'suggestion' ) . "\n\n<links>\n" . self::to_prompt_json( $items ) . "\n</links>",
			'files'  => array(),
		);
	}

	/**
	 * Does $candidate repeat words of $outside? Compares word stems (first ~70 %),
	 * because suffixes and compounds hide repetition in languages like Hungarian.
	 * Mirrors repeatsSentence() in src/js/core/linkfix.js.
	 */
	public static function repeats( string $outside, string $candidate ): bool {
		$outside   = mb_strtolower( $outside );
		$candidate = mb_strtolower( trim( $candidate ) );
		if ( '' === $candidate || '' === trim( $outside ) ) {
			return false;
		}
		if ( false !== mb_strpos( $outside, $candidate ) ) {
			return true;
		}
		preg_match_all( '/[\p{L}\p{N}]+/u', $candidate, $m );
		$words = array_filter(
			$m[0],
			static function ( $w ) {
				return mb_strlen( $w ) >= 4;
			}
		);
		if ( ! $words ) {
			return false;
		}
		$repeated = 0;
		foreach ( $words as $w ) {
			$stem = mb_substr( $w, 0, max( 4, (int) ceil( mb_strlen( $w ) * 0.7 ) ) );
			if ( false !== mb_strpos( $outside, $stem ) ) {
				++$repeated;
			}
		}
		return $repeated / count( $words ) >= 0.6;
	}

	/**
	 * A rewritten sentence is usable only if the [[link]] encloses whole words
	 * and the old link text is gone. For links that merely share their text with
	 * another link, the words may stay inside a longer link, but it must change.
	 * Mirrors parseRewrite() in linkfix.js.
	 */
	public static function valid_rewrite( string $rewrite, string $old_text, bool $duplicate = false ): bool {
		if ( ! preg_match( '/^(.*?)\[\[([^\[\]]+)\]\](.*)$/u', $rewrite, $m ) ) {
			return false;
		}
		if ( preg_match( '/[\p{L}\p{N}]$/u', $m[1] ) || preg_match( '/^[\p{L}\p{N}]/u', $m[3] ) ) {
			return false; // Link boundary inside a word.
		}
		$old = mb_strtolower( trim( $old_text ) );
		if ( '' === $old ) {
			return true;
		}
		if ( mb_strtolower( trim( $m[2] ) ) === $old ) {
			return false;
		}
		return $duplicate || false === mb_strpos( mb_strtolower( $m[1] . ' ' . $m[2] . ' ' . $m[3] ), $old );
	}

	public function validate( array $output, array $input ) {
		$known     = array();
		$sentences = array();
		$duplicates = array();
		foreach ( self::items( $input, $this->max_items() ) as $item ) {
			$id               = (string) ( $item['id'] ?? '' );
			$known[ $id ]     = self::text( $item['text'] ?? '', 200 );
			$duplicates[ $id ] = 'duplicate' === ( $item['hint'] ?? '' );
			// Paragraph text outside the link: the marked [[link]] part removed.
			$sentences[ $id ] = (string) preg_replace( '/\[\[.*?\]\]/u', ' ', self::text( $item['sentence'] ?? '', self::MAX_CONTEXT ) );
		}

		$items = array();
		foreach ( (array) ( $output['items'] ?? array() ) as $row ) {
			$id = (string) ( $row['id'] ?? '' );
			if ( ! isset( $known[ $id ] ) || ! in_array( $row['verdict'] ?? '', array( 'improve', 'fail' ), true ) ) {
				continue; // Unknown IDs (hallucinations) are dropped.
			}
			$outside    = $sentences[ $id ];
			$suggestion = self::clean_suggestion( $row['suggestion'] ?? '', 120 );
			$anchor     = self::text( $row['anchor'] ?? '', 200 );
			$fix        = in_array( $row['fix'] ?? '', array( 'relink', 'rewrite' ), true ) ? $row['fix'] : 'replace';
			$rejected     = '';
			$rejected_why = 'repeats';
			$rewrite    = self::text( $row['rewrite'] ?? '', self::MAX_CONTEXT + 1 );
			// A cut sentence or one that runs over a line break is not usable.
			if ( mb_strlen( $rewrite ) > self::MAX_CONTEXT || false !== mb_strpos( $rewrite, '⏎' ) ) {
				$rewrite = '';
			}

			// rewrite: exactly one non-empty [[link]] in the new sentence.
			if ( 'rewrite' === $fix && 1 !== preg_match_all( '/\[\[([^\[\]]+)\]\]/u', $rewrite ) ) {
				$fix = '' !== $anchor ? 'relink' : 'replace';
			}
			if ( 'rewrite' === $fix && ! self::valid_rewrite( $rewrite, $known[ $id ], $duplicates[ $id ] ) ) {
				$rejected     = (string) preg_replace( '/\[\[|\]\]/u', '', $rewrite );
				$rejected_why = 'bad_rewrite';
				$fix          = 'replace';
			}
			if ( 'rewrite' !== $fix ) {
				$rewrite = '';
			}

			// relink: the anchor must really be in the paragraph, outside the link.
			if ( 'relink' === $fix && ( '' === $anchor || false === mb_strpos( $outside, $anchor ) || mb_strtolower( $anchor ) === mb_strtolower( $known[ $id ] ) ) ) {
				$fix    = 'replace';
				$anchor = '';
			}
			if ( 'rewrite' === $fix ) {
				$anchor     = '';
				$suggestion = '';
			} elseif ( 'replace' === $fix ) {
				$anchor = '';
				// A replacement that is already in the sentence would duplicate it.
				if ( '' !== $suggestion && self::repeats( $outside, $suggestion ) ) {
					$rejected   = $suggestion; // Shown to the editor: why the field is empty.
					$suggestion = '';
				}
				if ( mb_strtolower( $suggestion ) === mb_strtolower( $known[ $id ] ) ) {
					$suggestion = '';
				}
			} else {
				$suggestion = '';
			}
			$items[ $id ] = array(
				'rewrite'    => $rewrite,
				'verdict'    => $row['verdict'],
				'fix'        => $fix,
				'anchor'     => $anchor,
				'suggestion' => $suggestion,
				'rejected'   => $rejected,
				'rejected_why' => '' !== $rejected ? $rejected_why : '',
				'reason'     => self::text( $row['reason'] ?? '', 300 ),
			);
		}
		return array( 'items' => $items );
	}
}
