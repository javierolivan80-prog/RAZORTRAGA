/**
 * Eventos de presentación: contrato entre el presentador (que conoce el resultado del motor) y los directores de
 * FX y audio. Así los efectos y el sonido se disparan desde el mismo evento, en el mismo fotograma, y el código de
 * efectos no se mezcla con la lógica de premios.
 */
export type PresentationEvent =
  | { type: 'spinStart'; reels: number }
  | { type: 'reelAccelerated'; reel: number }
  | { type: 'reelStop'; reel: number; symbols: readonly string[] }
  | { type: 'allReelsStopped' }
  | { type: 'anticipation'; reel: number }
  | { type: 'bonusTitleLand'; index: number; total: number }
  | { type: 'bonusLine'; index: number }
  | { type: 'bonusBoom' }
  | { type: 'countTick' }
  | { type: 'countDone'; celebrate: boolean }
  | { type: 'symbolsExit'; count: number }
  | { type: 'revealCell'; index: number; total: number }
  | { type: 'coinHop'; index: number; total: number }
  | { type: 'coinValue'; index: number; total: number; cx: number }
  | { type: 'multiCharge'; factor: number }
  | { type: 'multiApply'; factor: number }
  | { type: 'collectStart'; coins: number }
  | { type: 'collectHit'; index: number; total: number }
  | { type: 'collectDone'; cx: number }
  | { type: 'respin'; index: number }
  | { type: 'stackAnticipate' }
  | { type: 'stackRecharge' }
  | { type: 'suspenseStart'; cells: number }
  | { type: 'suspenseBeat'; index: number; total: number }
  | { type: 'revealSlam'; symbol: string }
  | { type: 'stackLand'; reels: number }
  | { type: 'stackExtend'; rows: number }
  | { type: 'multiplierUp'; value: number }
  | { type: 'celebrate'; tier: 'win' | 'nice' | 'big' | 'mega' | 'max' };

type Listener<E extends PresentationEvent> = (e: E) => void;

export class EventBus {
  private listeners = new Map<string, Set<Listener<never>>>();

  on<T extends PresentationEvent['type']>(
    type: T,
    fn: Listener<Extract<PresentationEvent, { type: T }>>,
  ): () => void {
    let set = this.listeners.get(type);
    if (!set) {
      set = new Set();
      this.listeners.set(type, set);
    }
    set.add(fn);
    return () => {
      set.delete(fn);
    };
  }

  emit(e: PresentationEvent): void {
    const set = this.listeners.get(e.type);
    if (!set) return;
    for (const fn of [...set]) (fn as Listener<PresentationEvent>)(e);
  }

  /** Elimina todos los suscriptores (limpieza). */
  clear(): void {
    this.listeners.clear();
  }

  count(type: PresentationEvent['type']): number {
    return this.listeners.get(type)?.size ?? 0;
  }
}
