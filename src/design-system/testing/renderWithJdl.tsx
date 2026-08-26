import type { ReactElement } from 'react';
import { render, type RenderOptions } from '@testing-library/react';
import { JdlProvider } from '../providers/JdlProvider';
import type { Direction } from '../tokens';

export function renderWithJdl(ui:ReactElement, options:RenderOptions & {direction?:Direction} = {}) {
  const {direction='rtl',...renderOptions} = options;
  return render(<JdlProvider direction={direction}>{ui}</JdlProvider>,renderOptions);
}
