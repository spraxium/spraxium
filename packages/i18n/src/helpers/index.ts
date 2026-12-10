export { defineTranslations } from './define-translations';
export {
  buildChoiceLocalizations,
  buildOptionLocalizations,
  buildSlashLocalizations,
} from './slash-localizations';
export {
  resolveSelectI18n,
  resolveSelectOptionI18n,
  resolveModalI18n,
  resolveModalFieldI18n,
  buildLocalizedButton,
  buildLocalizedSelect,
  buildLocalizedModal,
  buildLocalizedEmbed,
  buildLocalizedV2,
} from '../components';
export type {
  BuildLocalizedButtonOptions,
  BuildLocalizedSelectOptions,
  BuildLocalizedModalOptions,
  BuildLocalizedEmbedOptions,
  BuildLocalizedV2Options,
  LocalizedV2Service,
  ComponentConstructor,
  ComponentsTargetConstructor,
} from '../components';
