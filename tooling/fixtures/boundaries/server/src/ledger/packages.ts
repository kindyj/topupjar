// Forbidden: installed for the repository, but not declared by this workspace.
import typescript from 'typescript';
// Allowed: declared.
import express from 'express';

export const packages = [typescript, express];
