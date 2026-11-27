import { describe, expect, it } from 'vitest';
import { classifyPlayStationListing } from '../../packages/core/src/classifier.js';
import {
  buildOmkoiMonthCalendar,
  OMKOI_DEFAULT_TARGET,
  parseOmkoiNotice,
} from '../../packages/adapters-nature/src/index.js';

describe('PlayStation Thailand product classification', () => {
  it('identifies standalone PS5 consoles accurately', () => {
    const std = classifyPlayStationListing('คอนโซล PS5 - 1TB', 'https://store.sony.co.th/ps5');
    expect(std.category).toBe('console');
    expect(std.variantSlug).toBe('ps5-standard-1tb');

    const digital = classifyPlayStationListing('PS5 Digital Edition - 825GB');
    expect(digital.category).toBe('console');
    expect(digital.variantSlug).toBe('ps5-digital-825gb');

    const pro = classifyPlayStationListing('Sony PlayStation 5 Pro - 2TB Console');
    expect(pro.category).toBe('console');
    expect(pro.variantSlug).toBe('ps5-pro-2tb');
  });

  it('separates bundles and accessories from standalone consoles', () => {
    const bundle = classifyPlayStationListing('PS5 Console 1TB Bundle + EA Sports FC 26');
    expect(bundle.category).toBe('bundle');

    const bundleTh = classifyPlayStationListing('ชุดเครื่อง PS5 1TB พร้อมเกม');
    expect(bundleTh.category).toBe('bundle');

    const accessory = classifyPlayStationListing('DualSense Wireless Controller Cobalt Blue');
    expect(accessory.category).toBe('accessory');

    const accessoryTh = classifyPlayStationListing('จอยไร้สาย DualSense Edge PS5');
    expect(accessoryTh.category).toBe('accessory');
  });
});

describe('Omkoi reservation rules and Buddhist Era calendar parsing', () => {
  it('parses registration opening notice and converts Thai BE year 2569 to 2026', () => {
    const html = `
      <div>ระบบเปิดให้จองตั้งแต่เวลา 08.00 น. วันที่ 4 พฤศจิกายน 2569</div>
      <div>ข้อตกลง วิธีการลงทะเบียน เลือกวัน กรอกข้อมูล เลือกบริการ ยืนยันการจอง</div>
      <div data-sitekey="6LdliPwrAAAAAMF9URyByyvHywifDZUT1vPhBrO7"></div>
    `;
    const parsed = parseOmkoiNotice(html);
    expect(parsed.registrationOpensAt).toBe('2026-11-04T01:00:00.000Z');
    expect(parsed.hasRecaptchaGate).toBe(true);
    expect(parsed.stepsDetected).toHaveLength(6);
  });

  it('marks Wednesdays as closed and respects seasonal bounds', () => {
    const decDays = buildOmkoiMonthCalendar(
      OMKOI_DEFAULT_TARGET,
      '2026-12',
      '2026-11-27T05:00:00.000Z',
    );
    // 2026-12-02 is a Wednesday
    const wed = decDays.find((d) => d.date === '2026-12-02');
    expect(wed?.status).toBe('closed_weekday');

    // 2026-12-05 is a Saturday in season
    const sat = decDays.find((d) => d.date === '2026-12-05');
    expect(sat?.status).toBe('open');
    expect(sat?.totalQuota).toBe(230);

    // 2026-11-10 is before seasonStart 2026-11-12
    const novDays = buildOmkoiMonthCalendar(
      OMKOI_DEFAULT_TARGET,
      '2026-11',
      '2026-11-27T05:00:00.000Z',
    );
    expect(novDays.find((d) => d.date === '2026-11-10')?.status).toBe('out_of_season');
  });
});
