import { inAppBrowser } from '../core/location.service';
import { browserOf, helpSteps } from './location-help';

const CHROME_ANDROID = 'Mozilla/5.0 (Linux; Android 14; SM-A146B) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Mobile Safari/537.36';
const SAMSUNG = 'Mozilla/5.0 (Linux; Android 14; SM-A146B) AppleWebKit/537.36 (KHTML, like Gecko) SamsungBrowser/26.0 Chrome/122.0 Mobile Safari/537.36';
const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1';
const FACEBOOK = CHROME_ANDROID.replace('Mobile Safari/537.36', 'Mobile Safari/537.36 [FB_IAB/FB4A;FBAV/480.0;]');

describe('aide à la localisation', () => {
  it('reconnaît le navigateur', () => {
    expect(browserOf(CHROME_ANDROID)).toBe('android');
    expect(browserOf(SAMSUNG)).toBe('samsung');
    expect(browserOf(IPHONE)).toBe('ios');
    expect(inAppBrowser(FACEBOOK)).toBe(true);
    expect(inAppBrowser(CHROME_ANDROID)).toBe(false);
  });

  it('donne les étapes adaptées à la cause du refus', () => {
    expect(helpSteps('site', 'android')).toEqual(['locHelp.site.android.1', 'locHelp.site.android.2', 'locHelp.back']);
    expect(helpSteps('device', 'samsung')).toEqual(['locHelp.device.android.1', 'locHelp.device.samsung.2', 'locHelp.back']);
    expect(helpSteps('device', 'ios')[0]).toBe('locHelp.device.ios.1');
    expect(helpSteps('inapp', 'android')).toEqual(['locHelp.inapp.1', 'locHelp.inapp.2']);
    expect(helpSteps('dismissed', 'ios')).toEqual(['locHelp.dismissed.1']);
  });
});
