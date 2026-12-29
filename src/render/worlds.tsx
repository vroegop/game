import type { ComponentType } from 'react';
import type { WorldId } from '../app/screens';
import { CampWorld } from './CampWorld';

export const worlds: Record<WorldId, ComponentType> = { camp: CampWorld };
