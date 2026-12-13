import { InstallService } from './install.service';

describe('InstallService', () => {
  it('captures the browser prompt and only reports installation after appinstalled', async () => {
    const service = new InstallService();
    const event = new Event('beforeinstallprompt', { cancelable: true });
    const prompt = jasmine.createSpy('prompt').and.resolveTo();
    Object.defineProperties(event, {
      prompt: { value: prompt },
      userChoice: { value: Promise.resolve({ outcome: 'accepted' }) }
    });
    window.dispatchEvent(event);
    expect(event.defaultPrevented).toBeTrue();
    expect(service.available()).toBeTrue();
    await service.install();
    expect(prompt).toHaveBeenCalled();
    expect(service.available()).toBeFalse();
    expect(service.installed()).toBeFalse();
    window.dispatchEvent(new Event('appinstalled'));
    expect(service.installed()).toBeTrue();
  });
});
