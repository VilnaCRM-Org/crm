import { createElement, type ReactElement } from 'react';

import type { ModuleLoader } from '../../types/reliability';
import type { ComponentModule, MuiThemeShellModule } from '../../types/theme/providers';

export default class ThemedChunkLoader<TProps extends object = Record<never, never>> {
  constructor(
    private readonly content: ModuleLoader<ComponentModule<TProps>>,
    private readonly shell: ModuleLoader<MuiThemeShellModule>
  ) {}

  public async load(): Promise<ComponentModule<TProps>> {
    const [{ default: Content }, { default: Shell }] = await Promise.all([
      this.content.load(),
      this.shell.load(),
    ]);

    function Themed(props: TProps): ReactElement {
      return createElement(Shell, null, createElement(Content, props));
    }

    return { default: Themed };
  }
}
