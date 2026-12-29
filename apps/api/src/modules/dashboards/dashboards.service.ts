import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import {
  type Dashboard,
  MAX_DASHBOARDS,
  type SaveDashboardInput,
  widgetSchema,
} from '@liiv/shared';
import type { Dashboard as DashboardRow } from '@prisma/client';
import { z } from 'zod';
import { PrismaService } from '../../database/prisma.service';

@Injectable()
export class DashboardsService {
  constructor(private readonly prisma: PrismaService) {}

  async list(userId: string): Promise<Dashboard[]> {
    const rows = await this.prisma.dashboard.findMany({
      where: { userId },
      orderBy: { createdAt: 'asc' },
    });
    return rows.map(toDashboard);
  }

  async get(userId: string, id: string): Promise<Dashboard> {
    const row = await this.prisma.dashboard.findFirst({ where: { id, userId } });
    if (!row) throw new NotFoundException('Dashboard not found.');
    return toDashboard(row);
  }

  async create(userId: string, name: string): Promise<Dashboard> {
    if ((await this.prisma.dashboard.count({ where: { userId } })) >= MAX_DASHBOARDS) {
      throw new ConflictException(`You can have up to ${MAX_DASHBOARDS} dashboards.`);
    }
    return toDashboard(await this.prisma.dashboard.create({ data: { userId, name } }));
  }

  async save(userId: string, id: string, { name, widgets }: SaveDashboardInput) {
    const { count } = await this.prisma.dashboard.updateMany({
      where: { id, userId },
      data: { name, widgets },
    });
    if (count === 0) throw new NotFoundException('Dashboard not found.');
    return this.get(userId, id);
  }

  async remove(userId: string, id: string): Promise<void> {
    const { count } = await this.prisma.dashboard.deleteMany({ where: { id, userId } });
    if (count === 0) throw new NotFoundException('Dashboard not found.');
  }
}

const toDashboard = ({ id, name, widgets, updatedAt }: DashboardRow): Dashboard => ({
  id,
  name,
  widgets: z.array(widgetSchema).parse(widgets),
  updatedAt: updatedAt.toISOString(),
});
