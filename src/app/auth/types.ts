export type LoginDesignVariant = 'warm' | 'glass' | 'bold' | 'minimal';

export type LoginFormState = {
  username: string;
  password: string;
  rememberMe: boolean;
};

export type RegisterFormState = {
  fullName: string;
  username: string;
  email: string;
  phone: string;
  password: string;
  organizationId: string;
};

export type RegistrationProgramOption = {
  organizationId: string;
  organizationName: string;
};

export type CharityQuote = {
  text: string;
  source: string;
  context: string;
};
