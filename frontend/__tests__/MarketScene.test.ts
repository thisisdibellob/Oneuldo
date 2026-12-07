import { createMarketScene, restoreMarketScene } from '../src/game/marketScene';
import { buildMarketScenarioMission, getMarketCartTotal, getMarketProduct } from '../src/game/scenarios';
import { MarketBehaviorTracker } from '../src/behavior/marketBehaviorTracker';
import { enqueueBehaviorEvents } from '../src/behavior/behaviorEventQueue';
import { createMissionSession } from '../src/game/marketMissionSession';
import { getMarketContrastProductIds } from '../src/game/marketAlternatives';
jest.mock('expo-crypto', () => ({ randomUUID: () => '10000000-0000-4000-8000-000000000001' }));
jest.mock('../src/behavior/behaviorEventQueue', () => ({
  enqueueBehaviorEvents: jest.fn(async () => 0), flushBehaviorEventQueue: jest.fn(async () => undefined),
  assertBehaviorEventsAcknowledged: jest.fn(async () => undefined),
}));

it('AI missions keep their recorded purchase requirements without implicit stockout or extra choice exercises', () => {
  const mission = buildMarketScenarioMission('S01');
  const session = createMissionSession({ seed: 'ai-mission-contract',
    learning: { stockoutEnabled: true, budgetChoiceEnabled: true, checkoutReviewMode: 'overcharge' } }, mission);
  expect(session.learning.stockout).toBeNull();
  expect(session.learning.choiceTask).toBeNull();
  expect(session.config.learning).toMatchObject({ stockoutEnabled: false, budgetChoiceEnabled: false, checkoutReviewMode: 'normal' });
  expect(session.environment.stationDetails.map(station => station.id)).toEqual(expect.arrayContaining(['checkout', 'checkout-2']));
  for (const target of mission.objectives) expect(session.stock[target.productId]).toBeGreaterThanOrEqual(target.quantity);
});

it.each(['S01','S02','S03','S05','S06','S07','S11','S12','S13'])('%s seed 반복 시 동일한 24개 슬롯과 목표·허용 대안을 보존한다', id => {
  for (let seed = 0; seed < 50; seed++) {
    const mission = buildMarketScenarioMission(id);
    const a = createMarketScene(mission, seed, 'same');
    expect(a).toEqual(createMarketScene(mission, seed, 'same'));
    expect(a.products).toHaveLength(24);
    expect(new Set(a.slots.map(s => s.slotId)).size).toBe(24);
    for (const o of mission.objectives) for (const productId of o.acceptedProductIds ?? [o.productId]) {
      expect(a.products.some(p => p.id === productId)).toBe(true);
    }
    for (const category of ['fresh','produce','meal','drink']) expect(a.products.filter(p => p.categoryId === category)).toHaveLength(6);
  }
});
it('seed 변경은 배치만 바꾸고 원래 미션을 수정하지 않는다', () => {
  const mission = buildMarketScenarioMission('S01');
  expect(createMarketScene(mission, 1).slots).not.toEqual(createMarketScene(mission, 2).slots);
  expect(mission.scene).toBeUndefined();
  expect(() => createMarketScene(mission, -1)).toThrow();
});
it.each([
  ['milk', ['milk-small','milk-large']], ['banana', ['banana-single']],
  ['curry', ['curry-one-mild']], ['juice', ['orange-juice-small']],
])('한 품목 CUSTOM %s도 실제 다른 규격을 제거하지 않는다', (id, contrasts) => {
  for (let seed = 0; seed < 50; seed++) {
    const mission = { ...buildMarketScenarioMission('S01'), scenarioId: 'CUSTOM', objectives: [{ productId: id as string, quantity: 1 }] };
    const scene = createMarketScene(mission, seed);
    expect(getMarketContrastProductIds(mission)).toEqual(expect.arrayContaining(contrasts as string[]));
    expect(scene.products.map(p => p.id)).toEqual(expect.arrayContaining(contrasts as string[]));
    const rendered = createMissionSession({ seed: String(seed) }, { ...mission, scene });
    expect(Object.values(rendered.shelfSlots).flat()).toEqual(expect.arrayContaining([id, ...contrasts]));
    expect(mission.objectives).toEqual([{productId:id,quantity:1}]);
  }
});
it('여러 규격이 미리보기 여섯 슬롯을 넘더라도 실제 진열대에 모두 남는다', () => {
  const mission = { ...buildMarketScenarioMission('S01'), scenarioId: 'CUSTOM',
    objectives: ['milk','premium-eggs','tofu','sausage'].map(productId => ({productId,quantity:1})) };
  const scene = createMarketScene(mission, 3);
  const rendered = createMissionSession({ seed: 'capacity' }, { ...mission, scene });
  expect(rendered.shelfSlots.fresh).toHaveLength(12);
  expect(rendered.shelfSlots.fresh).toEqual(expect.arrayContaining(getMarketContrastProductIds(mission)));
});
it('카탈로그가 바뀌어도 저장된 가격으로 복원하며 변조된 슬롯을 거부한다', () => {
  const scene = createMarketScene(buildMarketScenarioMission('S01'), 1);
  const original = getMarketProduct('milk')!.price;
  try {
    getMarketProduct('milk')!.price = 999;
    const restored = restoreMarketScene(scene);
    expect(getMarketCartTotal({milk: 1}, restored.scene!.products)).toBe(original);
  } finally { getMarketProduct('milk')!.price = original; }
  scene.slots[0].productId = 'invalid';
  expect(() => restoreMarketScene(scene)).toThrow();
});
it('시작 스냅샷과 실제 제공 목록·장바구니를 저장하고 성패 라벨을 생산하지 않는다', async () => {
  jest.useFakeTimers(); jest.clearAllMocks();
  const mission = restoreMarketScene(createMarketScene(buildMarketScenarioMission('S02'), 22));
  const tracker = new MarketBehaviorTracker('token', mission);
  tracker.shelfOpened('fresh');
  tracker.quantityChanged('milk', 0, 1, { milk: 1 });
  tracker.checkoutSubmitted({ milk: 1 });
  await tracker.abort({ milk: 1 });
  const events = jest.mocked(enqueueBehaviorEvents).mock.calls.flatMap(c => c[1]).map(e => e.event);
  expect(events[0].payload.marketContent).toMatchObject({ sceneSnapshot: mission.scene });
  const shelf = events.find(e => e.action.eventCode === 'SHOP.SHELF_OPENED')!;
  expect((shelf.payload.marketContent as { displayedProducts: unknown[] }).displayedProducts).toHaveLength(6);
  const submitted = events.find(e => e.action.eventCode === 'SHOP.CHECKOUT_SUBMITTED')!;
  expect(submitted.payload.marketContent).toMatchObject({ cart: { milk: 1 } });
  expect(events.every(e => e.action.stepOutcome === undefined && !e.taskResult)).toBe(true);
  expect(events.some(e => /WRONG|MATCHED|OVERSHOT|COMPLETED/.test(e.action.eventCode))).toBe(false);
  jest.useRealTimers();
});
