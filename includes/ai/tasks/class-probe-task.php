<?php
/**
 * Connection test used by Settings → BEARS ("Test" button).
 * Tiny prompt; for vision a 24×24 two-colour PNG is attached.
 *
 * @package Bears\Accessibility
 */

namespace Bears\Accessibility\AI;

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

final class Probe_Task extends Task {

	const TEST_PNG = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAABgAAAAYCAIAAABvFaqvAAAAJElEQVR4nGO4YGBAEBkkXCCIGEYNGjVo1KBRg0YNGjVo4A0CACae4h9Ev1nsAAAAAElFTkSuQmCC';

	/** @var bool */
	private $vision;

	public function __construct( bool $vision ) {
		$this->vision = $vision;
	}

	public function id(): string {
		return 'probe';
	}

	public function is_vision(): bool {
		return $this->vision;
	}

	public function system_instruction(): string {
		return 'Answer in at most five words.';
	}

	public function schema(): ?array {
		return null;
	}

	public function prepare( array $input ) {
		return array(
			'prompt' => $this->vision ? 'Which two colours does the attached image contain?' : 'Reply with the word OK.',
			'files'  => $this->vision ? array( self::TEST_PNG ) : array(),
		);
	}

	public function validate( array $output, array $input ) {
		return $output;
	}
}
