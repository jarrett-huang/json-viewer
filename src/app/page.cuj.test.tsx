import { act, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import App from './page';
import { XL_EXAMPLE_JSON_TEXT_LENGTH } from '@/components/json-viewer/assets/xlFixtures';
import { STORAGE_KEY } from '../../pro/licensing/usePro';

// Component tests verify the script boundary; CUJs exercise placement in the app.
jest.mock('next/script', () => ({ __esModule: true, default: () => null }));

describe('advertising CUJ', () => {
  const originalFlag = process.env.NEXT_PUBLIC_ADS_ENABLED;
  afterEach(() => {
    if (originalFlag === undefined) delete process.env.NEXT_PUBLIC_ADS_ENABLED;
    else process.env.NEXT_PUBLIC_ADS_ENABLED = originalFlag;
    localStorage.removeItem(STORAGE_KEY);
  });

  test('default app has no ad placement', () => {
    delete process.env.NEXT_PUBLIC_ADS_ENABLED;
    render(<App />);
    expect(screen.queryByRole('complementary', { name: 'Advertisement' })).toBeNull();
  });

  test('enabled free app places the ad below the working editor and above the footer', async () => {
    process.env.NEXT_PUBLIC_ADS_ENABLED = 'true';
    const user = userEvent.setup();
    render(<App />);
    const ad = screen.getByRole('complementary', { name: 'Advertisement' });
    expect(ad.previousElementSibling).toHaveClass('JsonViewer');
    expect(ad.nextElementSibling).toBe(screen.getByRole('contentinfo'));
    await user.click(screen.getByRole('button', { name: /^example$/i }));
    await user.click(screen.getByRole('tab', { name: /^view$/i }));
    expect(await screen.findByLabelText(/json viewer tree/i)).toBeInTheDocument();
    expect(ad).toBeInTheDocument();
  });

  test('enabled app stays ad-free for a saved Pro user', () => {
    process.env.NEXT_PUBLIC_ADS_ENABLED = 'true';
    localStorage.setItem(STORAGE_KEY, JSON.stringify({
      key: 'test-license', valid: true, checkedAt: Date.now(),
    }));
    render(<App />);
    expect(screen.queryByRole('complementary', { name: 'Advertisement' })).toBeNull();
  });
});

describe('CUJ regression coverage', () => {
  // Full app renders and user interactions need headroom on loaded CI runners.
  jest.setTimeout(15_000);
  test('app loads and JSON tree renders from editor sample', async () => {
    const user = userEvent.setup();
    render(<App />);

    expect(screen.getByText('jsonviewer.io')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /^example$/i }));
    await user.click(screen.getByRole('tab', { name: /^view$/i }));

    expect(await screen.findByLabelText(/json viewer tree/i)).toBeInTheDocument();
    expect(screen.getByText('JSON')).toBeInTheDocument();
  });

  test('expand and collapse toolbar interactions work', async () => {
    const user = userEvent.setup();
    render(<App />);

    await user.click(screen.getByRole('button', { name: /^example$/i }));
    await user.click(screen.getByRole('tab', { name: /^view$/i }));

    const tree = await screen.findByLabelText(/json viewer tree/i);

    await user.click(screen.getByRole('button', { name: /expand/i }));
    expect(await within(tree).findByText('web-app')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /collapse/i }));
    await waitFor(() => {
      expect(within(tree).queryByText('web-app')).not.toBeInTheDocument();
    });
  });

  test('unescape/undo path toggles nested JSON visibility', async () => {
    const user = userEvent.setup();
    render(<App />);

    await user.click(screen.getByRole('button', { name: /^example$/i }));
    await user.click(screen.getByRole('tab', { name: /^view$/i }));
    await user.click(screen.getByRole('button', { name: /expand/i }));

    expect(screen.queryByText('taglib-uri')).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /unescape/i }));
    expect(await screen.findByText('taglib-uri')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /undo unescape/i }));
    await waitFor(() => {
      expect(screen.queryByText('taglib-uri')).not.toBeInTheDocument();
    });
  });

  test('tree Enter/Space toggles expansion and does not start inline edit', async () => {
    const user = userEvent.setup();
    render(<App />);

    await user.click(screen.getByRole('button', { name: /^example$/i }));
    await user.click(screen.getByRole('tab', { name: /^view$/i }));

    // MUI v7 focuses the tree item itself rather than the tree container.
    act(() => screen.getAllByRole('treeitem')[0].focus());
    await user.keyboard('{Enter}');

    expect(await screen.findByText('web-app')).toBeInTheDocument();
    expect(screen.queryByLabelText(/edit key JSON/i)).not.toBeInTheDocument();

    await user.keyboard(' ');
    await waitFor(() => {
      expect(screen.queryByText('web-app')).not.toBeInTheDocument();
    });
  });

  test('edit tab supports format and minimize actions', async () => {
    const user = userEvent.setup();
    render(<App />);

    await user.click(screen.getByRole('tab', { name: /^edit$/i }));

    const editor = screen.getByLabelText(/json editor/i);
    await user.clear(editor);
    await user.click(editor);
    await user.paste('{"a":1}');

    await user.click(screen.getByRole('button', { name: /^format$/i }));
    await waitFor(() => {
      expect(screen.getByLabelText(/json editor/i)).toHaveValue('{\n  "a": 1\n}');
    });

    await user.click(screen.getByRole('button', { name: /^minimize$/i }));
    await waitFor(() => {
      expect(screen.getByLabelText(/json editor/i)).toHaveValue('{"a":1}');
    });
  });

  test('toolbar can load the XL JSON example', async () => {
    const user = userEvent.setup();
    render(<App />);

    expect(
      screen
        .getByRole('button', { name: /^example$/i })
        .querySelector('.animate-ping')
    ).not.toBeInTheDocument();

    const xlExampleButton = screen.getByRole('button', { name: /xl example/i });
    expect(xlExampleButton.querySelector('.animate-ping')).toBeInTheDocument();

    await user.click(xlExampleButton);

    await waitFor(() => {
      expect(
        (screen.getByLabelText(/json editor/i) as HTMLTextAreaElement).value
          .length
      ).toBeGreaterThanOrEqual(XL_EXAMPLE_JSON_TEXT_LENGTH);
    });
  });

  test('nav controls expose accessible button labels', () => {
    render(<App />);

    expect(screen.getByRole('button', { name: /go back/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /go forward/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /share url/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /more options/i })).toBeInTheDocument();
  });

  test('mobile/nav expanded panel visibility toggles', async () => {
    const user = userEvent.setup();
    render(<App />);

    await user.click(screen.getByRole('button', { name: /more options/i }));
    expect(await screen.findByRole('dialog', { name: /json viewer information/i })).toBeInTheDocument();

    const dialog = screen.getByRole('dialog', { name: /json viewer information/i });
    const closeButton = screen.getByRole('button', { name: /close information panel/i });
    expect(dialog).toHaveFocus();
    expect(closeButton).not.toHaveFocus();

    await user.click(closeButton);
    await waitFor(() => {
      expect(screen.queryByRole('dialog', { name: /json viewer information/i })).not.toBeInTheDocument();
    });
  });

  test('overlay closes on Escape key', async () => {
    const user = userEvent.setup();
    render(<App />);

    await user.click(screen.getByRole('button', { name: /more options/i }));
    expect(await screen.findByRole('dialog', { name: /json viewer information/i })).toBeInTheDocument();

    await user.keyboard('{Escape}');
    await waitFor(() => {
      expect(screen.queryByRole('dialog', { name: /json viewer information/i })).not.toBeInTheDocument();
    });
  });
});
