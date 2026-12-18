import { render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

describe('PublicDemoNotice', () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.resetModules();
  });

  it('não aparece fora da demo pública', async () => {
    const { PublicDemoNotice } = await import('./PublicDemoNotice');
    render(<PublicDemoNotice />);
    expect(screen.queryByRole('complementary', { name: 'Aviso da demonstração' })).toBeNull();
  });

  it('avisa sobre dados reais e o Gemini quando VITE_PUBLIC_DEMO=true', async () => {
    vi.stubEnv('VITE_PUBLIC_DEMO', 'true');
    const { PublicDemoNotice } = await import('./PublicDemoNotice');
    render(<PublicDemoNotice />);
    const notice = screen.getByRole('complementary', { name: 'Aviso da demonstração' });
    expect(notice).toHaveTextContent('Não use dados reais');
    expect(notice).toHaveTextContent('Gemini');
  });
});
