import express from 'express';
export type { ApiUser } from '../../shared/api-types';

export type AuthenticatedRequest = express.Request & {
  user?: import('../../shared/api-types').ApiUser;
};

export type { ValidatedRequest } from '../middleware/validateRequest';
