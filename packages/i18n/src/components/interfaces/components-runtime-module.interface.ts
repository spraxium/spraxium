import type {
  ButtonRenderer,
  COMPONENT_METADATA_KEYS,
  EmbedFactory,
  ModalRenderer,
  ModalSchemaBuilder,
  SelectRenderer,
  joinCustomId,
} from '@spraxium/components';

/** Narrow runtime contract loaded lazily from the optional `@spraxium/components` peer. */
export interface ComponentsRuntimeModule {
  readonly COMPONENT_METADATA_KEYS: typeof COMPONENT_METADATA_KEYS;
  readonly ButtonRenderer: typeof ButtonRenderer;
  readonly SelectRenderer: typeof SelectRenderer;
  readonly ModalSchemaBuilder: typeof ModalSchemaBuilder;
  readonly ModalRenderer: typeof ModalRenderer;
  readonly EmbedFactory: typeof EmbedFactory;
  readonly joinCustomId: typeof joinCustomId;
}
