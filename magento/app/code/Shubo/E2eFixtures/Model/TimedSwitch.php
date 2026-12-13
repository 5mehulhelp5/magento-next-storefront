<?php
declare(strict_types=1);

namespace Shubo\E2eFixtures\Model;

use Magento\Framework\FlagManager;

/**
 * A test-only switch kept in a flag, not in Magento's configuration (#360, #401): a plugin reads it, so turning it on
 * writes no setting and cleans no cache, and a test that stops halfway leaves nothing behind once the switch lapses on
 * its own after TTL seconds.
 *
 * One local Magento serves test runs in several worktrees, so changes are compare-and-set (`change()`), as with the
 * cache bridge's port: a run turns it on only when it is off, and off only when it is on; a second run that wants it
 * waits for the first.
 */
abstract class TimedSwitch
{
    public const TTL = 600;

    public function __construct(private readonly FlagManager $flags)
    {
    }

    /** The flag's code. */
    abstract protected function flag(): string;

    /** Whether the switch is on and has not lapsed. */
    public function isOn(?int $now = null): bool
    {
        $data = $this->flags->getFlagData($this->flag());
        return is_array($data) && self::active($data, $now ?? time());
    }

    /**
     * Turns the switch on (for TTL seconds) or off, only when its state is $expected; returns whether it did.
     */
    public function change(bool $on, bool $expected, ?int $now = null): bool
    {
        if ($this->isOn($now) !== $expected) {
            return false;
        }
        if ($on) {
            $this->flags->saveFlag($this->flag(), ['until' => ($now ?? time()) + static::TTL]);
        } else {
            $this->flags->deleteFlag($this->flag());
        }
        return true;
    }

    /** @param array<string, mixed> $data */
    public static function active(array $data, int $now): bool
    {
        $until = $data['until'] ?? null;
        return is_int($until) && $until > $now;
    }
}
