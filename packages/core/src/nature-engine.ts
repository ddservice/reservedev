import crypto from 'node:crypto';
import type {
  AdapterExecutionContext,
  NatureReservationAdapter,
  NatureReservationPlan,
  NotificationEvent,
} from '@reserve/contracts';
import type { ReserveDatabase } from '@reserve/db';
import { reserveEventBus } from './event-bus.js';

export class NatureReservationService {
  constructor(
    private readonly db: ReserveDatabase,
    private readonly adapters: NatureReservationAdapter[],
  ) {}

  async refreshTargetAndEvaluatePlans(
    targetId: string,
    monthIso: string,
    ctx: AdapterExecutionContext,
    htmlOverride?: string,
  ): Promise<{ matchedPlans: NatureReservationPlan[]; detectedNotice: string }> {
    const target = this.db.listNatureTargets().find((t) => t.id === targetId);
    if (!target) throw new Error(`Nature target "${targetId}" not found`);

    const adapter = this.adapters.find((a) => a.id === target.parkCode || a.id === 'omkoi');
    if (!adapter) throw new Error(`No adapter registered for nature target "${target.parkCode}"`);

    const report = await adapter.inspectAvailability(target, monthIso, ctx, htmlOverride);
    this.db.upsertNatureTarget(report.target);
    this.db.upsertNatureCalendarDays(report.days);

    const plans = this.db
      .listNaturePlans()
      .filter((p) => p.targetId === target.id && p.status !== 'cancelled');
    const matchedPlans: NatureReservationPlan[] = [];
    const now = new Date().toISOString();

    // Evaluate against every stored month (plans may span months), with this poll's days freshest.
    const freshDates = new Set(report.days.map((d) => d.date));
    const allDays = [
      ...this.db.listNatureCalendarDays(target.id).filter((d) => !freshDates.has(d.date)),
      ...report.days,
    ];

    for (const plan of plans) {
      const preflight = adapter.preparePreflight(report.target, plan, allDays);
      const nextStatus: NatureReservationPlan['status'] =
        preflight.status === 'paused_human_verification'
          ? 'paused_human_verification'
          : 'watching';

      const updated: NatureReservationPlan = {
        ...plan,
        matchedDate: preflight.matchedDate,
        status: nextStatus,
        preflightChecklist: preflight.checklist,
        lastEvaluatedAt: now,
        updatedAt: now,
      };
      this.db.upsertNaturePlan(updated);

      if (preflight.matchedDate && plan.status === 'watching') {
        matchedPlans.push(updated);
        const notif: NotificationEvent = {
          id: `notif-${crypto.randomUUID()}`,
          kind: 'nature_available',
          severity: 'success',
          title: `Nature slot matched: ${target.nameEn} (${preflight.matchedDate})`,
          message: `${preflight.note} Ready for human ID verification and Google reCAPTCHA confirmation.`,
          targetUrl: target.targetUrl,
          readAt: null,
          createdAt: now,
        };
        this.db.insertNotification(notif);
        reserveEventBus.publishNotification(notif);
      }
    }

    reserveEventBus.publish({
      type: 'nature_updated',
      payload: { targetId: target.id, monthIso, registrationOpen: report.registrationOpen },
      emittedAt: now,
    });

    return { matchedPlans, detectedNotice: report.detectedNotice };
  }
}
