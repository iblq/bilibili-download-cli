import { describe, it, expect } from 'vitest';
import { av2bv, bv2av } from '../src/utils/convert.js';
import { parseCondition, matchCondition, matchGroup } from '../src/conditions/engine.js';
import { renderFilename } from '../src/utils/format.js';
import type { ClipInfo } from '../src/models/index.js';

describe('AV/BV 互转', () => {
  it('av2bv 正确转换 (对照Java算法)', () => {
    expect(av2bv(111298867365120)).toBe('BV1L9Uoa9EUx');
    expect(av2bv(536870911)).toBe('BV1UM411d7LQ');
    expect(av2bv(536870912)).toBe('BV1Si4y1e72D');
    expect(av2bv(250000)).toBe('BV1Yx411w777');
  });

  it('bv2av 正确转换', () => {
    expect(bv2av('BV1L9Uoa9EUx')).toBe(111298867365120);
    expect(bv2av('BV1UM411d7LQ')).toBe(536870911);
    expect(bv2av('BV1Si4y1e72D')).toBe(536870912);
    expect(bv2av('BV1Yx411w777')).toBe(250000);
  });

  it('av2bv → bv2av 可逆', () => {
    const aids = [170001, 99999999, 12345678, 111298867365120, 536870911];
    for (const aid of aids) {
      const bv = av2bv(aid);
      expect(bv2av(bv)).toBe(aid);
    }
  });
});

describe('条件引擎', () => {
  const mockClip: ClipInfo = {
    avId: 'BV1Ra4y177SE',
    avTitle: '测试视频标题',
    cId: 12345,
    page: 3,
    title: '第三集',
    picPreview: '',
    upName: 'UP主',
    upId: '123',
    favTime: new Date('2024-06-01').getTime(),
    cTime: new Date('2023-12-01').getTime(),
    links: new Map(),
    availableQualities: [],
    remark: -1,
  };

  it('_: 通配符条件', () => {
    const c = parseCondition('_:_');
    expect(matchCondition(c, mockClip, 1)).toBe(true);
  });

  it('page: 精确匹配', () => {
    const c = parseCondition('page:3');
    expect(matchCondition(c, mockClip, 3)).toBe(true);
    expect(matchCondition(c, mockClip, 4)).toBe(false);
  });

  it('page:> 大于', () => {
    const c = parseCondition('page>2');
    expect(matchCondition(c, mockClip, 3)).toBe(true);
    expect(matchCondition(c, mockClip, 2)).toBe(false);
  });

  it('bv: 匹配', () => {
    const c = parseCondition('bv:BV1Ra4y177SE');
    expect(matchCondition(c, mockClip, 1)).toBe(true);
  });

  it('cTime:> 时间大于', () => {
    const c = parseCondition('cTime>2024-01-01');
    expect(matchCondition(c, mockClip, 1)).toBe(false);
    const c2 = parseCondition('cTime<2024-01-01');
    expect(matchCondition(c2, mockClip, 1)).toBe(true);
  });

  it('avTitle: 正则匹配', () => {
    const c = parseCondition('avTitle:.*测试.*');
    expect(matchCondition(c, mockClip, 1)).toBe(true);
  });

  it('条件组 AND', () => {
    const group = [
      parseCondition('page:3'),
      parseCondition('avTitle:.*测试.*'),
    ];
    expect(matchGroup(group, mockClip, 3)).toBe(true);
    expect(matchGroup(group, mockClip, 4)).toBe(false);
  });
});

describe('文件名模板', () => {
  const clip: ClipInfo = {
    avId: 'BV1Ra4y177SE',
    avTitle: '测试视频',
    cId: 12345,
    page: 3,
    title: 'P3标题',
    picPreview: '',
    upName: 'UP主',
    upId: '123',
    listName: '收藏夹名',
    listOwnerName: '',
    listOwnerId: '',
    favTime: new Date('2024-06-01').getTime(),
    cTime: new Date('2023-12-01').getTime(),
    links: new Map(),
    availableQualities: [],
    remark: -1,
  };

  it('基本占位符替换', () => {
    const result = renderFilename('UpName/avTitle-pAv3', clip, 80);
    expect(result).toBe('UP主/测试视频-p003');
  });

  it('条件格式化', () => {
    const result = renderFilename('avTitle(:listName -listName-)', clip, 80);
    // 条件成立时输出 -listName-，其中listName被替换为收藏夹名
    expect(result).toBe('测试视频-收藏夹名-');
  });

  it('条件不成立时不输出', () => {
    const clipWithoutList: ClipInfo = { ...clip, listName: '' };
    const result = renderFilename('avTitle(!listName -solo)', clipWithoutList, 80);
    expect(result).toBe('测试视频-solo');
  });
});
