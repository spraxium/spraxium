import type { SlashSelector } from '../types/slash-selector.type';

export interface SlashFilter {
  include?: ReadonlyArray<SlashSelector>;
  exclude?: ReadonlyArray<SlashSelector>;
}
