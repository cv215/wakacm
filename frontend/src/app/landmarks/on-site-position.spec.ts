import { TestBed } from '@angular/core/testing';
import { OnSitePosition } from './on-site-position';

describe('OnSitePosition', () => {
  let send: (lat: number, accuracy: number) => void;
  let fail: (code: number) => void;
  let component: OnSitePosition;

  beforeEach(() => {
    vi.useFakeTimers();
    vi.stubGlobal('navigator', { language: 'fr', geolocation: {
      watchPosition: (success: PositionCallback, error: PositionErrorCallback) => {
        fail = (code) => error({ code, PERMISSION_DENIED: 1, POSITION_UNAVAILABLE: 2, TIMEOUT: 3 } as GeolocationPositionError);
        send = (latitude, accuracy) => success({ coords: { latitude, longitude: 11.5, accuracy } } as GeolocationPosition);
        return 1;
      },
      clearWatch: vi.fn(),
    } });
    component = TestBed.runInInjectionContext(() => new OnSitePosition());
    component.measure();
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it('garde la mesure la plus précise une fois le GPS stabilisé', () => {
    send(3.9, 60);
    send(3.901, 14);
    send(3.95, 25);
    expect(component.position()).toBeNull();
    vi.advanceTimersByTime(8_000);
    expect(component.position()).toEqual({ lat: 3.901, lon: 11.5, accuracy: 14 });
  });

  it('attend tant que la position reste trop vague', () => {
    send(3.9, 80);
    vi.advanceTimersByTime(60_000);
    expect(component.position()).toBeNull();
    send(3.902, 20);
    expect(component.position()?.lat).toBe(3.902);
  });

  it('reprend seule après une coupure du GPS', () => {
    fail(2);
    vi.advanceTimersByTime(10_000);
    send(3.904, 12);
    expect(component.position()?.lat).toBe(3.904);
  });

  it('accepte aussitôt une excellente mesure', () => {
    send(3.903, 5);
    expect(component.position()?.accuracy).toBe(5);
  });
});
