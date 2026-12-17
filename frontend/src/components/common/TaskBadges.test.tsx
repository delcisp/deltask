import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { PriorityBadge, StatusBadge } from './TaskBadges';

describe('Badges de tarefa', () => {
  it('mostram texto, além da cor e do ícone', () => {
    render(
      <>
        <PriorityBadge priority="URGENT" />
        <StatusBadge status="IN_PROGRESS" />
      </>,
    );
    expect(screen.getByText('Urgente')).toBeInTheDocument();
    expect(screen.getByText('Em andamento')).toBeInTheDocument();
    expect(screen.getByText('Urgente').querySelector('svg')).not.toBeNull();
  });
});
