import { Type } from '@sinclair/typebox';

import { GAUDI_SCHEMA_DRAFT } from './common.js';

export const EpistemicStatusSchema = Type.Union(
  [
    Type.Literal('observed'),
    Type.Literal('reported'),
    Type.Literal('inferred'),
    Type.Literal('assumed'),
    Type.Literal('generated'),
    Type.Literal('validated'),
    Type.Literal('disputed'),
    Type.Literal('superseded'),
  ],
  {
    $id: 'gaudi://contracts/epistemics/status',
    $schema: GAUDI_SCHEMA_DRAFT,
    title: 'Epistemic status',
    description: 'The support and lifecycle status of a claim or representation.',
    'x-gaudi-schema-version': 1,
  },
);

export type EpistemicStatus =
  | 'observed'
  | 'reported'
  | 'inferred'
  | 'assumed'
  | 'generated'
  | 'validated'
  | 'disputed'
  | 'superseded';

export const DeterminationSchema = Type.Union(
  [
    Type.Literal('determined'),
    Type.Literal('bounded'),
    Type.Literal('underdetermined'),
    Type.Literal('suggestive'),
    Type.Literal('unsupported'),
    Type.Literal('contradicted'),
  ],
  {
    $id: 'gaudi://contracts/epistemics/determination',
    $schema: GAUDI_SCHEMA_DRAFT,
    title: 'Determination',
    description: 'How strongly the available substrate determines a conclusion.',
    'x-gaudi-schema-version': 1,
  },
);

export type Determination =
  | 'determined'
  | 'bounded'
  | 'underdetermined'
  | 'suggestive'
  | 'unsupported'
  | 'contradicted';
