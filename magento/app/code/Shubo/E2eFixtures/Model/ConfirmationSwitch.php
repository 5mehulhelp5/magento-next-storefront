<?php
declare(strict_types=1);

namespace Shubo\E2eFixtures\Model;

/**
 * The test-only switch that makes Magento ask new customers to confirm their address (#360), for the storefront's
 * browser test of registration with confirmation on (spec 05 section 3). While on, the plugin
 * `ForcedAccountConfirmation` answers `AccountConfirmation::isConfirmationRequired()` with true, whatever
 * `customer/create_account/confirm` says (TimedSwitch: no configuration written, ten minutes at most, compare-and-set).
 */
class ConfirmationSwitch extends TimedSwitch
{
    protected function flag(): string
    {
        return 'shubo_e2efixtures_account_confirmation';
    }
}
