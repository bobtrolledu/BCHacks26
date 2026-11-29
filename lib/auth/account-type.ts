/**
 * Value of the `account_type` claim (in the auth user's app metadata) that marks
 * a customer portal login. It is set only by server code with the service role,
 * so a browser cannot grant it to itself.
 */
export const CUSTOMER_ACCOUNT_TYPE = "customer";
