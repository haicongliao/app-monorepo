/** @jest-environment jsdom */

import { fireEvent, render, screen } from '@testing-library/react';
import { IntlProvider } from 'react-intl';

import enUS from '@onekeyhq/shared/src/locale/json/en_US.json';
import zhCN from '@onekeyhq/shared/src/locale/json/zh_CN.json';

import { SwapXmrPrivacyNotice } from './SwapXmrPrivacyNotice';

const mockRun = jest.fn();
const mockPushModal = jest.fn();
let mockEnabled = true;
let mockCanSend = true;
let mockConfirming = true;

jest.mock('@onekeyhq/components', () => ({
  Notice: ({
    testID,
    title,
    description,
    action,
  }: {
    testID: string;
    title?: string;
    description?: string;
    action?: { primary: string; onPrimaryPress: () => void };
  }) => (
    <div data-testid={testID}>
      <p>{title}</p>
      <p>{description}</p>
      {action ? (
        <button type="button" onClick={action.onPrimaryPress}>
          {action.primary}
        </button>
      ) : null}
    </div>
  ),
}));
jest.mock('@onekeyhq/kit/src/background/instance/backgroundApiProxy', () => ({
  __esModule: true,
  default: {},
}));
jest.mock('@onekeyhq/kit/src/hooks/useAppNavigation', () => ({
  __esModule: true,
  default: () => ({ pushModal: mockPushModal }),
}));
jest.mock('@onekeyhq/kit/src/hooks/usePromiseResult', () => ({
  usePromiseResult: () => ({
    run: mockRun,
    result: mockEnabled
      ? {
          scope: 'xmr--0:fixture-account:true',
          state: { enabled: true },
          readiness: {
            canSend: mockCanSend,
            blocksLeft: mockCanSend ? 0 : 110,
          },
          balance: {
            spendable: '300000000000',
            frozen: [
              { reason: 'needsPassword', amountParsed: '0.5' },
              ...(mockConfirming
                ? [{ reason: 'confirming', amountParsed: '0.4' }]
                : []),
            ],
          },
        }
      : // Readiness and balance are not read while privacy is off.
        { scope: 'xmr--0:fixture-account:true', state: { enabled: false } },
  }),
}));
jest.mock(
  '@onekeyhq/kit/src/views/AssetDetails/pages/TokenDetails/LocalWalletPasswordAlert',
  () => ({
    LocalWalletPasswordAlert: ({ onVerified }: { onVerified: () => void }) => (
      <button type="button" onClick={onVerified}>
        Verify password
      </button>
    ),
  }),
);

function renderNotice(onBalanceVerified = jest.fn()) {
  render(
    <IntlProvider locale="en" messages={enUS}>
      <SwapXmrPrivacyNotice
        accountId="fixture-account"
        networkId="xmr--0"
        fromAmount="0.6"
        onBalanceVerified={onBalanceVerified}
      />
    </IntlProvider>,
  );
  return onBalanceVerified;
}

beforeEach(() => {
  mockRun.mockClear();
  mockPushModal.mockClear();
  mockEnabled = true;
});

it.each([true, false])(
  'keeps password verification available for spendable wallets (confirming: %s)',
  (confirming) => {
    mockCanSend = true;
    mockConfirming = confirming;
    const onBalanceVerified = renderNotice();
    expect(!!screen.queryByTestId('swap-xmr-privacy-notice')).toBe(confirming);
    fireEvent.click(screen.getByRole('button', { name: 'Verify password' }));
    expect(mockRun).toHaveBeenCalledTimes(1);
    expect(onBalanceVerified).toHaveBeenCalledTimes(1);
  },
);

it('shows the sync requirement while the wallet cannot send', () => {
  mockCanSend = false;
  mockConfirming = true;
  renderNotice();
  expect(screen.getByTestId('swap-xmr-privacy-notice')).toBeTruthy();
  expect(screen.queryByRole('button', { name: 'Verify password' })).toBeNull();
});

it('asks for privacy sync in the app locale', () => {
  mockEnabled = false;
  render(
    <IntlProvider locale="zh-CN" messages={zhCN}>
      <SwapXmrPrivacyNotice
        accountId="fixture-account"
        networkId="xmr--0"
        walletId="fixture-wallet"
        fromAmount="0.6"
      />
    </IntlProvider>,
  );
  const notice = screen.getByTestId('swap-xmr-privacy-notice');
  expect(notice.textContent).toContain(
    zhCN.swap_privacy_sync_required__msg.replace('{symbol}', 'XMR'),
  );
  expect(notice.textContent).not.toContain('Turn on privacy sync');
  fireEvent.click(
    screen.getByRole('button', { name: zhCN['global.settings'] }),
  );
  expect(mockPushModal).toHaveBeenCalledTimes(1);
  expect(screen.queryByRole('button', { name: 'Verify password' })).toBeNull();
});
