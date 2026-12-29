// Forbidden: the server declares express, shared does not.
import express from 'express';
// Allowed: declared.
import { z } from 'zod';

export const packages = [express, z];
