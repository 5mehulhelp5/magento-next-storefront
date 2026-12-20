<?php
declare(strict_types=1);

namespace Shubo\E2eFixtures\Model;

use Magento\Framework\Exception\InputException;
use Magento\Framework\Exception\NoSuchEntityException;
use Magento\Framework\FlagManager;
use Magento\Quote\Model\MaskedQuoteIdToQuoteIdInterface;

/**
 * The test-only slow placement of one cart (P6-7, #69): the next order placed from that cart is placed, then its answer
 * waits the given seconds, so the storefront's placement runs out of time with the order already in Magento (spec 06
 * section 8, case 11: a lost answer). Kept in a flag, by quote ID, for TTL seconds at most; the plugin
 * `SlowOrderAnswer` reads it after `placeOrder` and uses an entry once. Every other cart, and every shopper, is untouched.
 */
class SlowPlacement
{
    public const FLAG = 'shubo_e2efixtures_slow_placement';

    public const TTL = 600;

    public const MAX_SECONDS = 60;

    public function __construct(
        private readonly FlagManager $flags,
        private readonly MaskedQuoteIdToQuoteIdInterface $maskedQuoteIds
    ) {
    }

    /**
     * Makes the next order of that cart (masked ID) answer `$seconds` late; 0 removes it. Answers the seconds set.
     *
     * @throws InputException for seconds outside 0 to MAX_SECONDS
     * @throws NoSuchEntityException for an unknown cart
     */
    public function set(string $maskedId, int $seconds, ?int $now = null): int
    {
        if ($seconds < 0 || $seconds > self::MAX_SECONDS) {
            throw new InputException(__('Slow placement: seconds must be 0 to %1.', self::MAX_SECONDS));
        }
        $quoteId = $this->maskedQuoteIds->execute($maskedId);
        $now ??= time();
        $entries = $this->live($now);
        unset($entries[$quoteId]);
        if ($seconds > 0) {
            $entries[$quoteId] = ['seconds' => $seconds, 'until' => $now + self::TTL];
        }
        $this->save($entries);
        return $seconds;
    }

    /** The seconds the order of that quote waits, once: the entry is removed as it is read. 0 when none. */
    public function take(int $quoteId, ?int $now = null): int
    {
        $entries = $this->live($now ?? time());
        $seconds = (int) ($entries[$quoteId]['seconds'] ?? 0);
        if ($seconds > 0) {
            unset($entries[$quoteId]);
            $this->save($entries);
        }
        return $seconds;
    }

    /** @return array<int, array{seconds: int, until: int}> */
    private function live(int $now): array
    {
        $data = $this->flags->getFlagData(self::FLAG);
        $entries = [];
        foreach (is_array($data) ? $data : [] as $quoteId => $entry) {
            if (is_array($entry) && is_int($entry['seconds'] ?? null) && TimedSwitch::active($entry, $now)) {
                $entries[(int) $quoteId] = ['seconds' => $entry['seconds'], 'until' => $entry['until']];
            }
        }
        return $entries;
    }

    /** @param array<int, array{seconds: int, until: int}> $entries */
    private function save(array $entries): void
    {
        if ($entries === []) {
            $this->flags->deleteFlag(self::FLAG);
            return;
        }
        $this->flags->saveFlag(self::FLAG, $entries);
    }
}
