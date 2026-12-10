import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { map, Observable } from 'rxjs';
import { ApiSuccess } from '../../core/models/api.models';
import { Homepage } from '../../core/models/homepage.models';
import { environment } from '../../../environments/environment';

@Injectable({ providedIn: 'root' })
export class HomeService {
  private readonly http = inject(HttpClient);
  private readonly baseUrl = environment.apiUrl;

  getHomepage(): Observable<Homepage> {
    return this.http
      .get<ApiSuccess<{ homepage: Homepage }>>(`${this.baseUrl}/homepage`)
      .pipe(map((response) => response.data.homepage));
  }
}
