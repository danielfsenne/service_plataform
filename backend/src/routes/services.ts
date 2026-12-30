import type { PrismaClient, Service } from '@prisma/client';
import { Router } from 'express';
import { notFound } from '../lib/errors.js';
import { asyncHandler } from '../middlewares/asyncHandler.js';

const toResponse = (service: Service) => ({
  slug: service.slug,
  name: service.name,
  summary: service.summary,
  description: service.description,
  priceCents: service.priceCents,
  deliveryDays: service.deliveryDays,
  // O SQLite não tem listas; os itens são guardados um por linha.
  includes: service.includes.split('\n'),
});

export function servicesRouter(prisma: PrismaClient) {
  const router = Router();

  router.get('/', asyncHandler(async (_req, res) => {
    const services = await prisma.service.findMany({ where: { active: true }, orderBy: { priceCents: 'asc' } });
    res.json({ services: services.map(toResponse) });
  }));

  router.get('/:slug', asyncHandler(async (req, res) => {
    const service = await prisma.service.findFirst({ where: { slug: req.params.slug, active: true } });
    if (!service) throw notFound('Serviço não encontrado.');
    res.json({ service: toResponse(service) });
  }));

  return router;
}
