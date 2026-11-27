import type {
  AdapterExecutionContext,
  NatureAvailabilityReport,
  NatureCalendarDay,
  NaturePreflightResult,
  NatureReservationAdapter,
  NatureReservationPlan,
  NatureReservationTarget,
} from '@reserve/contracts';
import { sanitizeUntrustedText, validateSafeHttpUrl } from '@reserve/core';

export const OMKOI_RESERVATION_URL = 'https://wildlifesanctuaryfca16.com/omkoi/reservation';

export const OMKOI_DEFAULT_TARGET: NatureReservationTarget = {
  id: 'nature-omkoi',
  parkCode: 'omkoi',
  nameTh: 'เขตรักษาพันธุ์สัตว์ป่าอมก๋อย (ดอยม่อนจอง)',
  nameEn: 'Omkoi Wildlife Sanctuary (Doi Mon Chong)',
  targetUrl: OMKOI_RESERVATION_URL,
  registrationOpensAt: '2026-11-04T01:00:00.000Z', // 08:00 ICT (UTC+7)
  registrationNoticeTh: 'ระบบเปิดให้จองตั้งแต่เวลา 08.00 น. วันที่ 4 พฤศจิกายน 2569',
  seasonStart: '2026-11-12',
  seasonEnd: '2027-02-14',
  dailyQuota: 230,
  closedWeekdays: [3], // Wednesday
  status: 'watching',
  lastCheckedAt: null,
};

const THAI_MONTHS: Record<string, number> = {
  มกราคม: 1,
  กุมภาพันธ์: 2,
  มีนาคม: 3,
  เมษายน: 4,
  พฤษภาคม: 5,
  มิถุนายน: 6,
  กรกฎาคม: 7,
  สิงหาคม: 8,
  กันยายน: 9,
  ตุลาคม: 10,
  พฤศจิกายน: 11,
  ธันวาคม: 12,
};

/**
 * Parses Thai registration opening notice (including Buddhist Era year conversion)
 * from public Omkoi reservation HTML.
 */
export function parseOmkoiNotice(html: string): {
  noticeTh: string;
  registrationOpensAt: string | null;
  hasRecaptchaGate: boolean;
  stepsDetected: string[];
} {
  const cleanText = sanitizeUntrustedText(html, 4000);
  const noticeMatch = cleanText.match(
    /ระบบเปิดให้จองตั้งแต่เวลา\s*(\d{1,2})[.:](\d{2})\s*น\.\s*วันที่\s*(\d{1,2})\s+([^\s]+)\s+(\d{4})/,
  );

  let registrationOpensAt: string | null = null;
  let noticeTh = OMKOI_DEFAULT_TARGET.registrationNoticeTh;

  if (noticeMatch) {
    const [, hourStr, minStr, dayStr, monthTh, yearBeStr] = noticeMatch;
    noticeTh = noticeMatch[0];
    const monthNum = monthTh ? THAI_MONTHS[monthTh] : undefined;
    const yearBe = Number(yearBeStr);
    const day = Number(dayStr);
    const hour = Number(hourStr);
    const minute = Number(minStr);
    if (monthNum && Number.isFinite(yearBe) && yearBe > 2400) {
      const yearCe = yearBe - 543;
      const isoLocal = `${yearCe}-${String(monthNum).padStart(2, '0')}-${String(day).padStart(2, '0')}T${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}:00+07:00`;
      const d = new Date(isoLocal);
      if (!Number.isNaN(d.getTime())) {
        registrationOpensAt = d.toISOString();
      }
    }
  }

  const expectedSteps = [
    'ข้อตกลง',
    'วิธีการลงทะเบียน',
    'เลือกวัน',
    'กรอกข้อมูล',
    'เลือกบริการ',
    'ยืนยันการจอง',
  ];
  const stepsDetected = expectedSteps.filter((step) => cleanText.includes(step));
  const hasRecaptchaGate = /recaptcha|6LdliPwrAAAA|ยืนยันการจอง/i.test(html);

  return {
    noticeTh,
    registrationOpensAt,
    hasRecaptchaGate,
    stepsDetected,
  };
}

/**
 * Builds deterministic calendar day availability for a YYYY-MM month using
 * Omkoi's published seasonal window, Wednesday closure rule, daily quota (230),
 * and registration opening time.
 */
export function buildOmkoiMonthCalendar(
  target: NatureReservationTarget,
  monthIso: string,
  nowIso: string,
  quotaOverrides: Record<string, number> = {},
): NatureCalendarDay[] {
  const [yStr, mStr] = monthIso.split('-');
  const year = Number(yStr);
  const month = Number(mStr);
  if (!Number.isInteger(year) || !Number.isInteger(month) || month < 1 || month > 12) {
    throw new Error(`Invalid month format "${monthIso}" (expected YYYY-MM)`);
  }

  const daysInMonth = new Date(Date.UTC(year, month, 0)).getUTCDate();
  const opensTime = target.registrationOpensAt ? new Date(target.registrationOpensAt).getTime() : 0;
  const nowTime = new Date(nowIso).getTime();
  const registrationOpen = nowTime >= opensTime;

  const days: NatureCalendarDay[] = [];
  for (let day = 1; day <= daysInMonth; day += 1) {
    const dateStr = `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
    const weekday = new Date(`${dateStr}T00:00:00Z`).getUTCDay();
    const totalQuota = target.dailyQuota ?? 230;

    if (dateStr < target.seasonStart || dateStr > target.seasonEnd) {
      days.push({
        targetId: target.id,
        date: dateStr,
        status: 'out_of_season',
        remainingQuota: 0,
        totalQuota,
        note: `Outside official season (${target.seasonStart} to ${target.seasonEnd})`,
        checkedAt: nowIso,
      });
      continue;
    }

    if (target.closedWeekdays.includes(weekday)) {
      days.push({
        targetId: target.id,
        date: dateStr,
        status: 'closed_weekday',
        remainingQuota: 0,
        totalQuota,
        note: 'Closed on Wednesdays per sanctuary schedule',
        checkedAt: nowIso,
      });
      continue;
    }

    if (!registrationOpen) {
      days.push({
        targetId: target.id,
        date: dateStr,
        status: 'not_yet_open',
        remainingQuota: null,
        totalQuota,
        note: target.registrationNoticeTh,
        checkedAt: nowIso,
      });
      continue;
    }

    const remaining = quotaOverrides[dateStr] ?? null;
    if (remaining !== null && remaining <= 0) {
      days.push({
        targetId: target.id,
        date: dateStr,
        status: 'full',
        remainingQuota: 0,
        totalQuota,
        note: 'Daily quota exhausted (0 remaining)',
        checkedAt: nowIso,
      });
      continue;
    }

    days.push({
      targetId: target.id,
      date: dateStr,
      status: 'open',
      remainingQuota: remaining,
      totalQuota,
      note:
        remaining !== null
          ? `${remaining} / ${totalQuota} slots exposed`
          : `Season open (daily limit ${totalQuota}; exact live slot verified in Step 3)`,
      checkedAt: nowIso,
    });
  }

  return days;
}

export class OmkoiNatureReservationAdapter implements NatureReservationAdapter {
  public readonly id = 'omkoi';

  async inspectAvailability(
    target: NatureReservationTarget,
    monthIso: string,
    ctx: AdapterExecutionContext,
    htmlOverride?: string,
  ): Promise<NatureAvailabilityReport> {
    validateSafeHttpUrl(target.targetUrl);
    const start = Date.now();
    const nowIso = new Date().toISOString();

    let html = htmlOverride ?? '';
    if (!html && ctx.allowLiveNetwork) {
      try {
        const res = await fetch(target.targetUrl, {
          headers: { 'User-Agent': ctx.userAgent, 'Accept-Language': 'th-TH,th;q=0.9,en;q=0.8' },
          signal: AbortSignal.timeout(ctx.timeoutMs),
        });
        if (res.ok) {
          html = await res.text();
        }
      } catch {
        // Preserve deterministic baseline schedule on transient network errors
      }
    }

    const parsed = html
      ? parseOmkoiNotice(html)
      : {
          noticeTh: target.registrationNoticeTh,
          registrationOpensAt: target.registrationOpensAt,
          hasRecaptchaGate: true,
          stepsDetected: ['ข้อตกลง', 'วิธีการลงทะเบียน', 'เลือกวัน', 'กรอกข้อมูล', 'เลือกบริการ', 'ยืนยันการจอง'],
        };

    const updatedTarget: NatureReservationTarget = {
      ...target,
      registrationNoticeTh: parsed.noticeTh,
      registrationOpensAt: parsed.registrationOpensAt ?? target.registrationOpensAt,
      lastCheckedAt: nowIso,
    };

    const opensAt = updatedTarget.registrationOpensAt
      ? new Date(updatedTarget.registrationOpensAt).getTime()
      : 0;
    const registrationOpen = Date.now() >= opensAt;

    const days = buildOmkoiMonthCalendar(updatedTarget, monthIso, nowIso);
    updatedTarget.status = registrationOpen ? 'open_detected' : 'watching';

    return {
      target: updatedTarget,
      days,
      registrationOpen,
      detectedNotice: parsed.noticeTh,
      latencyMs: Date.now() - start,
    };
  }

  preparePreflight(
    target: NatureReservationTarget,
    plan: NatureReservationPlan,
    days: NatureCalendarDay[],
  ): NaturePreflightResult {
    const candidateDates = [plan.preferredDate, ...plan.alternativeDates];
    const dayMap = new Map(days.map((d) => [d.date, d]));

    const notYetOpen = candidateDates.some((d) => dayMap.get(d)?.status === 'not_yet_open');
    if (notYetOpen) {
      return {
        status: 'blocked_not_open',
        matchedDate: null,
        checklist: [
          `Wait for official opening: ${target.registrationNoticeTh}`,
          `Confirm group size (${plan.participantCount} participants) and Thai ID card scans`,
        ],
        note: 'Registration window is not open yet; no submission attempted.',
      };
    }

    for (const date of candidateDates) {
      const day = dayMap.get(date);
      if (!day || day.status !== 'open') continue;
      if (day.remainingQuota !== null && day.remainingQuota < plan.participantCount) continue;

      return {
        status: 'paused_human_verification',
        matchedDate: date,
        checklist: [
          '1. ข้อตกลง: Review sanctuary rules & accept agreement',
          '2. วิธีการลงทะเบียน: Complete self-certification modal (risks, terms, fitness)',
          `3. เลือกวัน: Verify live quota for ${date} (${plan.participantCount} participants)`,
          `4. กรอกข้อมูล: Enter ${plan.participantCount} participant profiles & upload Thai ID / Passport images`,
          '5. เลือกบริการ: Select sanctuary porter/camp services',
          '6. ยืนยันการจอง: Human completes Google reCAPTCHA & clicks final confirmation',
        ],
        note: `Matched ${date} for ${plan.participantCount} participant(s). Paused strictly before human ID upload & Google reCAPTCHA.`,
      };
    }

    return {
      status: 'no_matching_quota',
      matchedDate: null,
      checklist: [
        'Preferred and alternative dates are currently full, closed (Wednesday), or out of season.',
      ],
      note: 'No preferred or alternative dates currently match available quota.',
    };
  }
}
