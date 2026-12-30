import { readFileSync } from 'node:fs';
import { Router } from 'express';
import swaggerUi from 'swagger-ui-express';
import { parse } from 'yaml';

export function docsRouter() {
  const document = parse(readFileSync('openapi.yaml', 'utf8')) as swaggerUi.JsonObject;
  const router = Router();
  router.use('/', swaggerUi.serve, swaggerUi.setup(document));
  return router;
}
