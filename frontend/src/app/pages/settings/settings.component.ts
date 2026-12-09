import { Component } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterModule } from '@angular/router';
import { TranslateModule, TranslateService } from '@ngx-translate/core';
import { ImageFallbackDirective } from '../../shared/image-fallback.directive';

@Component({
  selector: 'app-settings',
  standalone: true,
  imports: [CommonModule, RouterModule, TranslateModule, ImageFallbackDirective],
  templateUrl: './settings.component.html',
  styleUrls: ['./settings.component.scss']
})
export class SettingsComponent {
  selectedLanguage: 'es' | 'en' = 'es';

  constructor(private readonly translate: TranslateService) {
    this.selectedLanguage = this.translate.currentLang === 'en' ? 'en' : 'es';
  }

  changeLanguage(language: 'es' | 'en'): void {
    this.selectedLanguage = language;
    localStorage.setItem('language', language);
    this.translate.use(language);
  }

  // Estado simple de los ajustes
  settings = {
    soundEnabled: true,
    notificationsEnabled: false,
    darkMode: false
  };

  toggleSetting(key: keyof typeof this.settings) {
    this.settings[key] = !this.settings[key];
  }

  logOut() {
    console.log('Cerrando sesión desde ajustes...');
  }
}