<?php
/**
 * Timed captions of one short piece of a video's sound. The editor cuts the
 * sound into pieces of about two minutes, so requests stay small.
 *
 * @package Bears\Accessibility
 */

namespace Bears\Accessibility\AI\Tasks;

use Bears\Accessibility\AI\Task;
use WP_Error;

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

final class Captions_Task extends Task {
	use Target_Language;

	/** Base64 characters: about 2.5 minutes of 16 kHz mono WAV. */
	const MAX_BASE64 = 6600000;

	public function id(): string {
		return 'captions';
	}

	public function is_audio(): bool {
		return true;
	}

	public function system_instruction(): string {
		return 'You write captions for a video (WCAG 1.2.2) from its sound. Write everything that is said, word for word, in the language spoken, with numbers as digits. Cut it into captions of at most two short lines (about 80 characters) and at most 6 seconds. "start" and "end" are seconds from the beginning of THIS recording, with one decimal, matching the speech precisely. Note important sounds in square brackets in the spoken language (e.g. [music], [applause]). No speech and no important sound: return an empty list. Do not add anything that is not heard. JSON only.';
	}

	public function schema(): ?array {
		return array(
			'type'       => 'object',
			'properties' => array(
				'cues' => array(
					'type'  => 'array',
					'items' => array(
						'type'       => 'object',
						'properties' => array(
							'start' => array( 'type' => 'number' ),
							'end'   => array( 'type' => 'number' ),
							'text'  => array( 'type' => 'string' ),
						),
						'required'   => array( 'start', 'end', 'text' ),
					),
				),
			),
			'required'   => array( 'cues' ),
		);
	}

	public function prepare( array $input ) {
		$audio = (string) ( $input['audio'] ?? '' );
		// "UklGR" is "RIFF", the start of a WAV file.
		if ( 0 !== strpos( $audio, 'UklGR' ) || strlen( $audio ) > self::MAX_BASE64 || ! preg_match( '#^[A-Za-z0-9+/]+=*$#', substr( $audio, 0, 200 ) ) ) {
			return new WP_Error( 'bears_bad_audio', __( 'The sound of the video could not be sent.', 'bears-accessibility' ), array( 'status' => 400 ) );
		}
		return array(
			'prompt' => self::target_line( $input, 'the language spoken in the recording' ) . "\n\nWrite the captions of the attached recording.",
			'files'  => array( 'data:audio/wav;base64,' . $audio ),
		);
	}

	public function validate( array $output, array $input ) {
		$seconds = max( 0.0, (float) ( $input['seconds'] ?? 150 ) );
		$cues    = array();
		foreach ( array_slice( (array) ( $output['cues'] ?? array() ), 0, 200 ) as $cue ) {
			$start = max( 0.0, (float) ( $cue['start'] ?? 0 ) );
			$end   = min( $seconds, (float) ( $cue['end'] ?? 0 ) );
			$text  = self::text( $cue['text'] ?? '', 200 );
			if ( '' !== $text && $end > $start ) {
				$cues[] = array( 'start' => $start, 'end' => $end, 'text' => $text );
			}
		}
		return array( 'cues' => $cues );
	}
}
