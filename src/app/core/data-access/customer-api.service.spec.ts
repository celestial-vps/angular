import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { authInterceptor } from '../http/auth.interceptor';
import { CustomerApiService } from './customer-api.service';

describe('CustomerApiService', () => {
  let api: CustomerApiService;
  let http: HttpTestingController;

  beforeEach(() => {
    sessionStorage.clear();
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withInterceptors([authInterceptor])),
        provideHttpClientTesting(),
      ],
    });
    api = TestBed.inject(CustomerApiService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('uploads and removes a customer image using the Image relation endpoints', () => {
    const image = new File(['image-bytes'], 'customer.png', { type: 'image/png' });
    let updatedCustomer: unknown;
    api.uploadCustomerImage('customer-1', image).subscribe((customer) => {
      updatedCustomer = customer;
    });

    const uploadRequest = http.expectOne({
      method: 'POST',
      url: '/api/v1/customers/customer-1/image',
    });
    expect(uploadRequest.request.body).toBeInstanceOf(FormData);
    expect((uploadRequest.request.body as FormData).get('image')).toBe(image);
    uploadRequest.flush({
      id: 'customer-1',
      name: 'Customer',
      phone: '+628123456789',
      salesmanId: 'salesman-1',
      imageId: 'image-1',
      imageUrl: '/uploads/erp/customer.png',
      active: true,
    });
    expect(updatedCustomer).toMatchObject({
      imageId: 'image-1',
      imageUrl: '/uploads/erp/customer.png',
    });

    api.removeCustomerImage('customer-1').subscribe();
    const removeRequest = http.expectOne({
      method: 'DELETE',
      url: '/api/v1/customers/customer-1/image',
    });
    removeRequest.flush({
      id: 'customer-1',
      name: 'Customer',
      phone: '+628123456789',
      salesmanId: 'salesman-1',
      imageId: null,
      imageUrl: null,
      active: true,
    });
  });
});
