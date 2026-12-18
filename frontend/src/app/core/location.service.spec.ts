import { LocationService } from './location.service';

const coords = (accuracy: number) => ({ coords: { latitude: 4.064, longitude: 9.719, accuracy } }) as GeolocationPosition;
const failure = (code: number) => ({ code, PERMISSION_DENIED: 1, TIMEOUT: 3 }) as GeolocationPositionError;
const settle = () => new Promise((resolve) => setTimeout(resolve));

describe('Localisation automatique', () => {
  let success: PositionCallback;
  let error: PositionErrorCallback;
  let approximate: GeolocationPosition | null;
  const clearWatch = vi.fn();

  beforeEach(() => {
    clearWatch.mockClear();
    approximate = null;
    vi.stubGlobal('navigator', {
      geolocation: {
        watchPosition: (ok: PositionCallback, ko: PositionErrorCallback) => {
          success = ok;
          error = ko;
          return 7;
        },
        getCurrentPosition: (ok: PositionCallback, ko: PositionErrorCallback) => (approximate ? ok(approximate) : ko(failure(2))),
        clearWatch,
      },
    });
  });
  afterEach(() => vi.unstubAllGlobals());

  it('affine la position au fil des mesures', () => {
    const service = new LocationService();
    service.start();
    expect(service.locating()).toBe(true);
    success(coords(900));
    success(coords(12));
    expect(service.position()?.accuracy).toBe(12);
    expect(service.locating()).toBe(false);
  });

  it('se contente d’une position approchée quand le GPS ne répond pas', async () => {
    const service = new LocationService();
    approximate = coords(1500);
    service.start();
    error(failure(3));
    await settle();
    expect(service.position()?.accuracy).toBe(1500);
    expect(service.error()).toBeNull();
  });

  it('s’arrête et l’indique quand l’accès est refusé', () => {
    const service = new LocationService();
    service.start();
    error(failure(1));
    expect(service.error()).toBe('GPS_DENIED');
    expect(clearWatch).toHaveBeenCalledWith(7);
  });

  it('reprend seul après un GPS éteint, sans faire clignoter le message', async () => {
    vi.useFakeTimers();
    const service = new LocationService();
    service.start();
    error(failure(2));
    await vi.advanceTimersByTimeAsync(0);
    expect(service.error()).toBe('GPS_UNAVAILABLE');
    await vi.advanceTimersByTimeAsync(15_000);
    expect(service.locating()).toBe(true);
    expect(service.error()).toBe('GPS_UNAVAILABLE');
    success(coords(10));
    expect(service.error()).toBeNull();
    expect(service.position()?.accuracy).toBe(10);
    vi.useRealTimers();
  });

  it('localise au retour des réglages après un refus', () => {
    const service = new LocationService();
    service.start();
    error(failure(1));
    document.dispatchEvent(new Event('visibilitychange'));
    expect(service.locating()).toBe(true);
  });

  it('à l’entrée dans l’application, coupe le GPS dès la première position', () => {
    const service = new LocationService();
    service.warmUp();
    success(coords(20));
    expect(service.position()?.accuracy).toBe(20);
    expect(clearWatch).toHaveBeenCalledWith(7);
  });
});
