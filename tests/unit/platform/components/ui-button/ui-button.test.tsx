import { render, screen } from '@testing-library/react';

import UIButton from '@vilnacrm/platform-module/ui/ui-button';

describe('UIButton Component', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe('Rendering as link', () => {
    it('should render as anchor when string to prop is provided', () => {
      render(<UIButton to="/test-path">Test Link Button</UIButton>);

      const button = screen.getByRole('link');
      expect(button).toBeInTheDocument();
      expect(button).toHaveAttribute('href', '/test-path');
      expect(button.tagName.toLowerCase()).toBe('a');
    });

    it('should resolve object to props into a single href', () => {
      render(
        <UIButton to={{ pathname: '/home', search: '?tab=profile', hash: '#security' }}>
          Profile Link
        </UIButton>
      );

      expect(screen.getByRole('link')).toHaveAttribute('href', '/home?tab=profile#security');
    });

    it('falls back to a regular button when object to props resolve to an empty target', () => {
      render(<UIButton to={{}}>Empty Object Link</UIButton>);

      const button = screen.getByRole('button');
      expect(button).not.toHaveAttribute('href');
      expect(button.tagName.toLowerCase()).toBe('button');
    });

    it('should render with text content when used as link', () => {
      render(<UIButton to="/home">Go Home</UIButton>);

      expect(screen.getByText('Go Home')).toBeInTheDocument();
    });

    it('omits the button type attribute when rendered as a link', () => {
      render(
        <UIButton to="/test-path" type="submit">
          Submit Link
        </UIButton>
      );

      expect(screen.getByRole('link')).not.toHaveAttribute('type');
    });

    it('prefers the resolved to target over an explicit href prop', () => {
      render(
        <UIButton to="/expected-path" href="/ignored-path">
          Preferred Link
        </UIButton>
      );

      expect(screen.getByRole('link')).toHaveAttribute('href', '/expected-path');
    });
  });

  describe('Rendering as regular button', () => {
    it('should render as button when to prop is not provided', () => {
      render(<UIButton>Test Button</UIButton>);

      const button = screen.getByRole('button');
      expect(button).toBeInTheDocument();
      expect(button.tagName.toLowerCase()).toBe('button');
      expect(button).not.toHaveAttribute('href');
    });

    it('should render as button when to prop is empty string', () => {
      render(<UIButton to="">Empty To Prop</UIButton>);

      const button = screen.getByRole('button');
      expect(button).toBeInTheDocument();
      expect(button.tagName.toLowerCase()).toBe('button');
      expect(button).not.toHaveAttribute('to');
    });

    it('should render with text content when used as button', () => {
      render(<UIButton>Click Me</UIButton>);

      expect(screen.getByText('Click Me')).toBeInTheDocument();
    });
  });

  describe('Props passing', () => {
    it('should pass through other Button props', () => {
      render(<UIButton disabled>Disabled Button</UIButton>);

      const button = screen.getByRole('button');
      expect(button).toBeDisabled();
    });

    it('should pass through other Button props when used as link', () => {
      render(
        <UIButton to="/test" disabled>
          Disabled Link
        </UIButton>
      );

      const link = screen.getByRole('link');
      expect(link).toHaveClass('Mui-disabled');
    });

    it('respects an explicit component override instead of forcing an anchor', () => {
      render(
        <UIButton to="/test" component="button" type="submit">
          Override Button
        </UIButton>
      );

      const button = screen.getByRole('button');
      expect(button).not.toHaveAttribute('href');
      expect(button).toHaveAttribute('type', 'submit');
    });
  });

  describe('Theme integration', () => {
    it('should render with ThemeProvider wrapper', () => {
      render(<UIButton>Themed Button</UIButton>);

      const button = screen.getByRole('button');
      expect(button).toHaveClass('MuiButton-root');
    });
  });

  describe('Native loading props forwarding', () => {
    it('forwards loading and loadingPosition into the inner Button', () => {
      render(
        <UIButton type="submit" loading loadingPosition="center">
          Submit
        </UIButton>
      );

      const button = screen.getByRole('button', { name: 'Submit' });
      expect(button).toBeDisabled();
      expect(button).toHaveClass('MuiButton-loading');
    });

    it('forwards a custom loadingIndicator node without changing the accessible name', () => {
      render(
        <UIButton loading loadingIndicator={<span aria-hidden="true">spin</span>}>
          Submit
        </UIButton>
      );

      expect(screen.getByText('spin')).toBeInTheDocument();
      expect(screen.getByRole('button', { name: 'Submit' })).toBeInTheDocument();
    });

    it('applies no loading wiring on the anchor branch', () => {
      render(<UIButton to="/dashboard">Go</UIButton>);

      const link = screen.getByRole('link');
      expect(link.tagName.toLowerCase()).toBe('a');
      expect(link).not.toHaveClass('MuiButton-loading');
    });
  });

  describe('Outlined pill variant', () => {
    it('renders a native button carrying the declared pill and its compact size', () => {
      render(
        <>
          <UIButton variant="outlinedPill">Standard</UIButton>
          <UIButton variant="outlinedPill" size="small" disabled>
            Compact
          </UIButton>
        </>
      );

      const standard = screen.getByRole('button', { name: 'Standard' });
      const compact = screen.getByRole('button', { name: 'Compact' });

      expect(standard).toHaveClass('MuiButton-outlinedPill', 'MuiButton-sizeMedium');
      expect(standard).not.toHaveClass('MuiButton-outlined');
      expect(standard).toHaveStyle({ borderRadius: '3.5625rem', padding: '0 1.5rem' });
      expect(compact).toHaveClass('MuiButton-outlinedPill', 'MuiButton-sizeSmall');
      expect(compact).toBeDisabled();
      expect(compact).toHaveStyle({ padding: '0 1.25rem', color: '#969B9D' });
    });
  });
});
