/* eslint-disable */
/** Internal type. DO NOT USE DIRECTLY. */
type Exact<T extends { [key: string]: unknown }> = { [K in keyof T]: T[K] };
/** Internal type. DO NOT USE DIRECTLY. */
export type Incremental<T> = T | { [P in keyof T]?: P extends ' $fragmentName' | '__typename' ? T[P] : never };
import type { DocumentTypeDecoration } from '@graphql-typed-document-node/core';
/** EAV attribute frontend input types. */
export type AttributeFrontendInputEnum =
  | 'BOOLEAN'
  | 'DATE'
  | 'DATETIME'
  | 'FILE'
  | 'GALLERY'
  | 'HIDDEN'
  | 'IMAGE'
  | 'MEDIA_IMAGE'
  | 'MULTILINE'
  | 'MULTISELECT'
  | 'PRICE'
  | 'SELECT'
  | 'TEXT'
  | 'TEXTAREA'
  | 'UNDEFINED'
  | 'WEIGHT';

/** Defines the attribute characteristics to search for the `attribute_code` and `entity_type` to search. */
export type AttributeInput = {
  /** The unique identifier for an attribute code. This value should be in lowercase letters without spaces. */
  attribute_code?: string | null | undefined;
  /** The type of entity that defines the attribute. */
  entity_type?: string | null | undefined;
};

/** Specifies selected option for a select or multiselect attribute value. */
export type AttributeInputSelectedOption = {
  /** The attribute option value. */
  value: string;
};

/** Specifies the value for attribute. */
export type AttributeValueInput = {
  /** The code of the attribute. */
  attribute_code: string;
  /** An array containing selected options for a select or multiselect attribute. */
  selected_options?: Array<AttributeInputSelectedOption | null | undefined> | null | undefined;
  /** The value assigned to the attribute. */
  value?: string | null | undefined;
};

/** Defines an item to be added to the cart. */
export type CartItemInput = {
  /** An array of entered options for the base product, such as personalization text. */
  entered_options?: Array<EnteredOptionInput | null | undefined> | null | undefined;
  /** For a child product, the SKU of its parent product. */
  parent_sku?: string | null | undefined;
  /** The amount or number of an item to add. */
  quantity: number;
  /** The selected options for the base product, such as color or size, using the unique ID for an object such as `CustomizableRadioOption`, `CustomizableDropDownOption`, or `ConfigurableProductOptionsValues`. */
  selected_options?: Array<string | number | null | undefined> | null | undefined;
  /** The SKU of the product. */
  sku: string;
};

export type ContactUsInput = {
  /** The shopper's comment to the merchant. */
  comment: string;
  /** The email address of the shopper. */
  email: string;
  /** The full name of the shopper. */
  name: string;
  /** The shopper's telephone number. */
  telephone?: string | null | undefined;
};

/** The list of country codes. */
export type CountryCodeEnum =
  /** Andorra */
  | 'AD'
  /** United Arab Emirates */
  | 'AE'
  /** Afghanistan */
  | 'AF'
  /** Antigua & Barbuda */
  | 'AG'
  /** Anguilla */
  | 'AI'
  /** Albania */
  | 'AL'
  /** Armenia */
  | 'AM'
  /** Netherlands Antilles */
  | 'AN'
  /** Angola */
  | 'AO'
  /** Antarctica */
  | 'AQ'
  /** Argentina */
  | 'AR'
  /** American Samoa */
  | 'AS'
  /** Austria */
  | 'AT'
  /** Australia */
  | 'AU'
  /** Aruba */
  | 'AW'
  /** Åland Islands */
  | 'AX'
  /** Azerbaijan */
  | 'AZ'
  /** Bosnia & Herzegovina */
  | 'BA'
  /** Barbados */
  | 'BB'
  /** Bangladesh */
  | 'BD'
  /** Belgium */
  | 'BE'
  /** Burkina Faso */
  | 'BF'
  /** Bulgaria */
  | 'BG'
  /** Bahrain */
  | 'BH'
  /** Burundi */
  | 'BI'
  /** Benin */
  | 'BJ'
  /** St. Barthélemy */
  | 'BL'
  /** Bermuda */
  | 'BM'
  /** Brunei */
  | 'BN'
  /** Bolivia */
  | 'BO'
  /** Brazil */
  | 'BR'
  /** Bahamas */
  | 'BS'
  /** Bhutan */
  | 'BT'
  /** Bouvet Island */
  | 'BV'
  /** Botswana */
  | 'BW'
  /** Belarus */
  | 'BY'
  /** Belize */
  | 'BZ'
  /** Canada */
  | 'CA'
  /** Cocos (Keeling) Islands */
  | 'CC'
  /** Congo-Kinshasa */
  | 'CD'
  /** Central African Republic */
  | 'CF'
  /** Congo-Brazzaville */
  | 'CG'
  /** Switzerland */
  | 'CH'
  /** Côte d’Ivoire */
  | 'CI'
  /** Cook Islands */
  | 'CK'
  /** Chile */
  | 'CL'
  /** Cameroon */
  | 'CM'
  /** China */
  | 'CN'
  /** Colombia */
  | 'CO'
  /** Costa Rica */
  | 'CR'
  /** Cuba */
  | 'CU'
  /** Cape Verde */
  | 'CV'
  /** Christmas Island */
  | 'CX'
  /** Cyprus */
  | 'CY'
  /** Czech Republic */
  | 'CZ'
  /** Germany */
  | 'DE'
  /** Djibouti */
  | 'DJ'
  /** Denmark */
  | 'DK'
  /** Dominica */
  | 'DM'
  /** Dominican Republic */
  | 'DO'
  /** Algeria */
  | 'DZ'
  /** Ecuador */
  | 'EC'
  /** Estonia */
  | 'EE'
  /** Egypt */
  | 'EG'
  /** Western Sahara */
  | 'EH'
  /** Eritrea */
  | 'ER'
  /** Spain */
  | 'ES'
  /** Ethiopia */
  | 'ET'
  /** Finland */
  | 'FI'
  /** Fiji */
  | 'FJ'
  /** Falkland Islands */
  | 'FK'
  /** Micronesia */
  | 'FM'
  /** Faroe Islands */
  | 'FO'
  /** France */
  | 'FR'
  /** Gabon */
  | 'GA'
  /** United Kingdom */
  | 'GB'
  /** Grenada */
  | 'GD'
  /** Georgia */
  | 'GE'
  /** French Guiana */
  | 'GF'
  /** Guernsey */
  | 'GG'
  /** Ghana */
  | 'GH'
  /** Gibraltar */
  | 'GI'
  /** Greenland */
  | 'GL'
  /** Gambia */
  | 'GM'
  /** Guinea */
  | 'GN'
  /** Guadeloupe */
  | 'GP'
  /** Equatorial Guinea */
  | 'GQ'
  /** Greece */
  | 'GR'
  /** South Georgia & South Sandwich Islands */
  | 'GS'
  /** Guatemala */
  | 'GT'
  /** Guam */
  | 'GU'
  /** Guinea-Bissau */
  | 'GW'
  /** Guyana */
  | 'GY'
  /** Hong Kong SAR China */
  | 'HK'
  /** Heard &amp; McDonald Islands */
  | 'HM'
  /** Honduras */
  | 'HN'
  /** Croatia */
  | 'HR'
  /** Haiti */
  | 'HT'
  /** Hungary */
  | 'HU'
  /** Indonesia */
  | 'ID'
  /** Ireland */
  | 'IE'
  /** Israel */
  | 'IL'
  /** Isle of Man */
  | 'IM'
  /** India */
  | 'IN'
  /** British Indian Ocean Territory */
  | 'IO'
  /** Iraq */
  | 'IQ'
  /** Iran */
  | 'IR'
  /** Iceland */
  | 'IS'
  /** Italy */
  | 'IT'
  /** Jersey */
  | 'JE'
  /** Jamaica */
  | 'JM'
  /** Jordan */
  | 'JO'
  /** Japan */
  | 'JP'
  /** Kenya */
  | 'KE'
  /** Kyrgyzstan */
  | 'KG'
  /** Cambodia */
  | 'KH'
  /** Kiribati */
  | 'KI'
  /** Comoros */
  | 'KM'
  /** St. Kitts & Nevis */
  | 'KN'
  /** North Korea */
  | 'KP'
  /** South Korea */
  | 'KR'
  /** Kuwait */
  | 'KW'
  /** Cayman Islands */
  | 'KY'
  /** Kazakhstan */
  | 'KZ'
  /** Laos */
  | 'LA'
  /** Lebanon */
  | 'LB'
  /** St. Lucia */
  | 'LC'
  /** Liechtenstein */
  | 'LI'
  /** Sri Lanka */
  | 'LK'
  /** Liberia */
  | 'LR'
  /** Lesotho */
  | 'LS'
  /** Lithuania */
  | 'LT'
  /** Luxembourg */
  | 'LU'
  /** Latvia */
  | 'LV'
  /** Libya */
  | 'LY'
  /** Morocco */
  | 'MA'
  /** Monaco */
  | 'MC'
  /** Moldova */
  | 'MD'
  /** Montenegro */
  | 'ME'
  /** St. Martin */
  | 'MF'
  /** Madagascar */
  | 'MG'
  /** Marshall Islands */
  | 'MH'
  /** Macedonia */
  | 'MK'
  /** Mali */
  | 'ML'
  /** Myanmar (Burma) */
  | 'MM'
  /** Mongolia */
  | 'MN'
  /** Macau SAR China */
  | 'MO'
  /** Northern Mariana Islands */
  | 'MP'
  /** Martinique */
  | 'MQ'
  /** Mauritania */
  | 'MR'
  /** Montserrat */
  | 'MS'
  /** Malta */
  | 'MT'
  /** Mauritius */
  | 'MU'
  /** Maldives */
  | 'MV'
  /** Malawi */
  | 'MW'
  /** Mexico */
  | 'MX'
  /** Malaysia */
  | 'MY'
  /** Mozambique */
  | 'MZ'
  /** Namibia */
  | 'NA'
  /** New Caledonia */
  | 'NC'
  /** Niger */
  | 'NE'
  /** Norfolk Island */
  | 'NF'
  /** Nigeria */
  | 'NG'
  /** Nicaragua */
  | 'NI'
  /** Netherlands */
  | 'NL'
  /** Norway */
  | 'NO'
  /** Nepal */
  | 'NP'
  /** Nauru */
  | 'NR'
  /** Niue */
  | 'NU'
  /** New Zealand */
  | 'NZ'
  /** Oman */
  | 'OM'
  /** Panama */
  | 'PA'
  /** Peru */
  | 'PE'
  /** French Polynesia */
  | 'PF'
  /** Papua New Guinea */
  | 'PG'
  /** Philippines */
  | 'PH'
  /** Pakistan */
  | 'PK'
  /** Poland */
  | 'PL'
  /** St. Pierre & Miquelon */
  | 'PM'
  /** Pitcairn Islands */
  | 'PN'
  /** Palestinian Territories */
  | 'PS'
  /** Portugal */
  | 'PT'
  /** Palau */
  | 'PW'
  /** Paraguay */
  | 'PY'
  /** Qatar */
  | 'QA'
  /** Réunion */
  | 'RE'
  /** Romania */
  | 'RO'
  /** Serbia */
  | 'RS'
  /** Russia */
  | 'RU'
  /** Rwanda */
  | 'RW'
  /** Saudi Arabia */
  | 'SA'
  /** Solomon Islands */
  | 'SB'
  /** Seychelles */
  | 'SC'
  /** Sudan */
  | 'SD'
  /** Sweden */
  | 'SE'
  /** Singapore */
  | 'SG'
  /** St. Helena */
  | 'SH'
  /** Slovenia */
  | 'SI'
  /** Svalbard & Jan Mayen */
  | 'SJ'
  /** Slovakia */
  | 'SK'
  /** Sierra Leone */
  | 'SL'
  /** San Marino */
  | 'SM'
  /** Senegal */
  | 'SN'
  /** Somalia */
  | 'SO'
  /** Suriname */
  | 'SR'
  /** São Tomé & Príncipe */
  | 'ST'
  /** El Salvador */
  | 'SV'
  /** Syria */
  | 'SY'
  /** Eswatini */
  | 'SZ'
  /** Turks & Caicos Islands */
  | 'TC'
  /** Chad */
  | 'TD'
  /** French Southern Territories */
  | 'TF'
  /** Togo */
  | 'TG'
  /** Thailand */
  | 'TH'
  /** Tajikistan */
  | 'TJ'
  /** Tokelau */
  | 'TK'
  /** Timor-Leste */
  | 'TL'
  /** Turkmenistan */
  | 'TM'
  /** Tunisia */
  | 'TN'
  /** Tonga */
  | 'TO'
  /** Turkey */
  | 'TR'
  /** Trinidad & Tobago */
  | 'TT'
  /** Tuvalu */
  | 'TV'
  /** Taiwan */
  | 'TW'
  /** Tanzania */
  | 'TZ'
  /** Ukraine */
  | 'UA'
  /** Uganda */
  | 'UG'
  /** U.S. Outlying Islands */
  | 'UM'
  /** United States */
  | 'US'
  /** Uruguay */
  | 'UY'
  /** Uzbekistan */
  | 'UZ'
  /** Vatican City */
  | 'VA'
  /** St. Vincent & Grenadines */
  | 'VC'
  /** Venezuela */
  | 'VE'
  /** British Virgin Islands */
  | 'VG'
  /** U.S. Virgin Islands */
  | 'VI'
  /** Vietnam */
  | 'VN'
  /** Vanuatu */
  | 'VU'
  /** Wallis & Futuna */
  | 'WF'
  /** Samoa */
  | 'WS'
  /** Yemen */
  | 'YE'
  /** Mayotte */
  | 'YT'
  /** South Africa */
  | 'ZA'
  /** Zambia */
  | 'ZM'
  /** Zimbabwe */
  | 'ZW';

/** The list of available currency codes. */
export type CurrencyEnum =
  | 'AED'
  | 'AFN'
  | 'ALL'
  | 'AMD'
  | 'ANG'
  | 'AOA'
  | 'ARS'
  | 'AUD'
  | 'AWG'
  | 'AZM'
  | 'AZN'
  | 'BAM'
  | 'BBD'
  | 'BDT'
  | 'BGN'
  | 'BHD'
  | 'BIF'
  | 'BMD'
  | 'BND'
  | 'BOB'
  | 'BRL'
  | 'BSD'
  | 'BTN'
  | 'BUK'
  | 'BWP'
  | 'BYN'
  | 'BZD'
  | 'CAD'
  | 'CDF'
  | 'CHE'
  | 'CHF'
  | 'CHW'
  | 'CLP'
  | 'CNY'
  | 'COP'
  | 'CRC'
  | 'CUP'
  | 'CVE'
  | 'CZK'
  | 'DJF'
  | 'DKK'
  | 'DOP'
  | 'DZD'
  | 'EEK'
  | 'EGP'
  | 'ERN'
  | 'ETB'
  | 'EUR'
  | 'FJD'
  | 'FKP'
  | 'GBP'
  | 'GEK'
  | 'GEL'
  | 'GHS'
  | 'GIP'
  | 'GMD'
  | 'GNF'
  | 'GQE'
  | 'GTQ'
  | 'GYD'
  | 'HKD'
  | 'HNL'
  | 'HRK'
  | 'HTG'
  | 'HUF'
  | 'IDR'
  | 'ILS'
  | 'INR'
  | 'IQD'
  | 'IRR'
  | 'ISK'
  | 'JMD'
  | 'JOD'
  | 'JPY'
  | 'KES'
  | 'KGS'
  | 'KHR'
  | 'KMF'
  | 'KPW'
  | 'KRW'
  | 'KWD'
  | 'KYD'
  | 'KZT'
  | 'LAK'
  | 'LBP'
  | 'LKR'
  | 'LRD'
  | 'LSL'
  | 'LSM'
  | 'LTL'
  | 'LVL'
  | 'LYD'
  | 'MAD'
  | 'MDL'
  | 'MGA'
  | 'MKD'
  | 'MMK'
  | 'MNT'
  | 'MOP'
  | 'MRO'
  | 'MUR'
  | 'MVR'
  | 'MWK'
  | 'MXN'
  | 'MYR'
  | 'MZN'
  | 'NAD'
  | 'NGN'
  | 'NIC'
  | 'NOK'
  | 'NPR'
  | 'NZD'
  | 'OMR'
  | 'PAB'
  | 'PEN'
  | 'PGK'
  | 'PHP'
  | 'PKR'
  | 'PLN'
  | 'PYG'
  | 'QAR'
  | 'RHD'
  | 'ROL'
  | 'RON'
  | 'RSD'
  | 'RUB'
  | 'RWF'
  | 'SAR'
  | 'SBD'
  | 'SCR'
  | 'SDG'
  | 'SEK'
  | 'SGD'
  | 'SHP'
  | 'SKK'
  | 'SLL'
  | 'SOS'
  | 'SRD'
  | 'STD'
  | 'SVC'
  | 'SYP'
  | 'SZL'
  | 'THB'
  | 'TJS'
  | 'TMM'
  | 'TND'
  | 'TOP'
  | 'TRL'
  | 'TRY'
  | 'TTD'
  | 'TWD'
  | 'TZS'
  | 'UAH'
  | 'UGX'
  | 'USD'
  | 'UYU'
  | 'UZS'
  | 'VEB'
  | 'VEF'
  | 'VND'
  | 'VUV'
  | 'WST'
  | 'XCD'
  | 'XOF'
  | 'XPF'
  | 'YER'
  | 'YTL'
  | 'ZAR'
  | 'ZMK'
  | 'ZWD';

/** Specifies the attribute code and value of a customer attribute. */
export type CustomerAddressAttributeInput = {
  /** The name assigned to the attribute. */
  attribute_code: string;
  /** The value assigned to the attribute. */
  value: string;
};

/** Contains details about a billing or shipping address. */
export type CustomerAddressInput = {
  /** The customer's city or town. */
  city?: string | null | undefined;
  /** The customer's company. */
  company?: string | null | undefined;
  /** The two-letter code representing the customer's country. */
  country_code?: CountryCodeEnum | null | undefined;
  country_id?: CountryCodeEnum | null | undefined;
  custom_attributes?: Array<CustomerAddressAttributeInput | null | undefined> | null | undefined;
  /** Custom attributes assigned to the customer address. */
  custom_attributesV2?: Array<AttributeValueInput | null | undefined> | null | undefined;
  /** Indicates whether the address is the default billing address. */
  default_billing?: boolean | null | undefined;
  /** Indicates whether the address is the default shipping address. */
  default_shipping?: boolean | null | undefined;
  /** The customer's fax number. */
  fax?: string | null | undefined;
  /** The first name of the person associated with the billing/shipping address. */
  firstname?: string | null | undefined;
  /** The family name of the person associated with the billing/shipping address. */
  lastname?: string | null | undefined;
  /** The middle name of the person associated with the billing/shipping address. */
  middlename?: string | null | undefined;
  /** The customer's ZIP or postal code. */
  postcode?: string | null | undefined;
  /** An honorific, such as Dr., Mr., or Mrs. */
  prefix?: string | null | undefined;
  /** An object containing the region name, region code, and region ID. */
  region?: CustomerAddressRegionInput | null | undefined;
  /** An array of strings that define the street number and name. */
  street?: Array<string | null | undefined> | null | undefined;
  /** A value such as Sr., Jr., or III. */
  suffix?: string | null | undefined;
  /** The customer's telephone number. */
  telephone?: string | null | undefined;
  /** The customer's Tax/VAT number (for corporate customers). */
  vat_id?: string | null | undefined;
};

/** Defines the customer's state or province. */
export type CustomerAddressRegionInput = {
  /** The state or province name. */
  region?: string | null | undefined;
  /** The address region code. */
  region_code?: string | null | undefined;
  /** The unique ID for a pre-defined region. */
  region_id?: number | null | undefined;
};

/** An input object for creating a customer. */
export type CustomerCreateInput = {
  /** Indicates whether the customer has enabled remote shopping assistance. */
  allow_remote_shopping_assistance?: boolean | null | undefined;
  /** The customer's custom attributes. */
  custom_attributes?: Array<AttributeValueInput | null | undefined> | null | undefined;
  /** The customer's date of birth. */
  date_of_birth?: string | null | undefined;
  dob?: string | null | undefined;
  /** The customer's email address. */
  email: string;
  /** The customer's first name. */
  firstname: string;
  /** The customer's gender (Male - 1, Female - 2). */
  gender?: number | null | undefined;
  /** Indicates whether the customer is subscribed to the company's newsletter. */
  is_subscribed?: boolean | null | undefined;
  /** The customer's family name. */
  lastname: string;
  /** The customer's middle name. */
  middlename?: string | null | undefined;
  /** The customer's password. */
  password?: string | null | undefined;
  /** An honorific, such as Dr., Mr., or Mrs. */
  prefix?: string | null | undefined;
  /** A value such as Sr., Jr., or III. */
  suffix?: string | null | undefined;
  /** The customer's Tax/VAT number (for corporate customers). */
  taxvat?: string | null | undefined;
};

/** An input object for updating a customer. */
export type CustomerUpdateInput = {
  /** Indicates whether the customer has enabled remote shopping assistance. */
  allow_remote_shopping_assistance?: boolean | null | undefined;
  /** The customer's custom attributes. */
  custom_attributes?: Array<AttributeValueInput | null | undefined> | null | undefined;
  /** The customer's date of birth. */
  date_of_birth?: string | null | undefined;
  dob?: string | null | undefined;
  /** The customer's first name. */
  firstname?: string | null | undefined;
  /** The customer's gender (Male - 1, Female - 2). */
  gender?: number | null | undefined;
  /** Indicates whether the customer is subscribed to the company's newsletter. */
  is_subscribed?: boolean | null | undefined;
  /** The customer's family name. */
  lastname?: string | null | undefined;
  /** The customer's middle name. */
  middlename?: string | null | undefined;
  /** An honorific, such as Dr., Mr., or Mrs. */
  prefix?: string | null | undefined;
  /** A value such as Sr., Jr., or III. */
  suffix?: string | null | undefined;
  /** The customer's Tax/VAT number (for corporate customers). */
  taxvat?: string | null | undefined;
};

/** Defines the customizable date type. */
export type CustomizableDateTypeEnum =
  | 'DATE'
  | 'DATE_TIME'
  | 'TIME';

/** Defines a customer-entered option. */
export type EnteredOptionInput = {
  /** The unique ID for a `CustomizableOptionInterface` object, such as a `CustomizableFieldOption`, `CustomizableFileOption`, or `CustomizableAreaOption` object. */
  uid: string | number;
  /** Text the customer entered. */
  value: string;
};

/** Defines a filter that matches the input exactly. */
export type FilterEqualTypeInput = {
  /** Use this attribute to exactly match the specified string. For example, to filter on a specific category ID, specify a value such as `5`. */
  eq?: string | null | undefined;
  /** Use this attribute to filter on an array of values. For example, to filter on category IDs 4, 5, and 6, specify a value of `["4", "5", "6"]`. */
  in?: Array<string | null | undefined> | null | undefined;
};

export type FilterMatchTypeEnum =
  | 'FULL'
  | 'PARTIAL';

/** Defines a filter that performs a fuzzy search. */
export type FilterMatchTypeInput = {
  /** Use this attribute to fuzzy match the specified string. For example, to filter on a specific SKU, specify a value such as `24-MB01`. */
  match?: string | null | undefined;
  /** Filter match type for fine-tuned results. Possible values FULL or PARTIAL. If match_type is not provided, returned results will default to FULL match. */
  match_type?: FilterMatchTypeEnum | null | undefined;
};

/** Defines a filter that matches a range of values, such as prices or dates. */
export type FilterRangeTypeInput = {
  /** Use this attribute to specify the lowest possible value in the range. */
  from?: string | null | undefined;
  /** Use this attribute to specify the highest possible value in the range. */
  to?: string | null | undefined;
};

/** The list of available order actions. */
export type OrderActionType =
  | 'CANCEL'
  | 'REORDER';

/** Defines the price type. */
export type PriceTypeEnum =
  | 'DYNAMIC'
  | 'FIXED'
  | 'PERCENT';

/** Defines the filters to be used in the search. A filter contains at least one attribute, a comparison operator, and the value that is being searched for. */
export type ProductAttributeFilterInput = {
  /** Attribute label: Brand */
  brand?: FilterEqualTypeInput | null | undefined;
  /** Deprecated: use `category_uid` to filter product by category ID. */
  category_id?: FilterEqualTypeInput | null | undefined;
  /** Filter product by the unique ID for a `CategoryInterface` object. */
  category_uid?: FilterEqualTypeInput | null | undefined;
  /** Filter product by category URL path. */
  category_url_path?: FilterEqualTypeInput | null | undefined;
  /** Attribute label: Colour */
  color?: FilterEqualTypeInput | null | undefined;
  /** Attribute label: Description */
  description?: FilterMatchTypeInput | null | undefined;
  /** Attribute label: Fit */
  fit?: FilterEqualTypeInput | null | undefined;
  /** Attribute label: Format */
  format?: FilterEqualTypeInput | null | undefined;
  /** Attribute label: Length */
  length?: FilterEqualTypeInput | null | undefined;
  /** Attribute label: Material */
  material?: FilterEqualTypeInput | null | undefined;
  /** Attribute label: Product Name */
  name?: FilterMatchTypeInput | null | undefined;
  /** Attribute label: Neckline */
  neckline?: FilterEqualTypeInput | null | undefined;
  /** Attribute label: Pattern */
  pattern?: FilterEqualTypeInput | null | undefined;
  /** Attribute label: Price */
  price?: FilterRangeTypeInput | null | undefined;
  /** Attribute label: Season */
  season?: FilterEqualTypeInput | null | undefined;
  /** Attribute label: Shoe size (EU) */
  shoe_size?: FilterEqualTypeInput | null | undefined;
  /** Attribute label: Short Description */
  short_description?: FilterMatchTypeInput | null | undefined;
  /** Attribute label: Size */
  size?: FilterEqualTypeInput | null | undefined;
  /** Attribute label: SKU */
  sku?: FilterEqualTypeInput | null | undefined;
  /** Attribute label: Sleeve length */
  sleeve_length?: FilterEqualTypeInput | null | undefined;
  /** Attribute label: Sustainable */
  sustainable?: FilterEqualTypeInput | null | undefined;
  /** The part of the URL that identifies the product */
  url_key?: FilterEqualTypeInput | null | undefined;
  /** Attribute label: Waist */
  waist?: FilterEqualTypeInput | null | undefined;
};

/** Specifies the attribute to use for sorting search results and indicates whether the results are sorted in ascending or descending order. It's possible to sort products using searchable attributes with enabled 'Use in Filter Options' option */
export type ProductAttributeSortInput = {
  /** Attribute label: Brand */
  brand?: SortEnum | null | undefined;
  /** Attribute label: Product Name */
  name?: SortEnum | null | undefined;
  /** Sort by the position assigned to each product. */
  position?: SortEnum | null | undefined;
  /** Attribute label: Price */
  price?: SortEnum | null | undefined;
  /** Sort by the search relevance score (default). */
  relevance?: SortEnum | null | undefined;
};

/** This enumeration states whether a product stock status is in stock or out of stock */
export type ProductStockStatus =
  | 'IN_STOCK'
  | 'OUT_OF_STOCK';

/** Indicates whether to return results in ascending or descending order. */
export type SortEnum =
  | 'ASC'
  | 'DESC';

export type StorefrontUrlTypeEnum =
  | 'CATEGORY'
  | 'CMS_PAGE'
  | 'PRODUCT';

/** Indicates the status of the request. */
export type SubscriptionStatusesEnum =
  | 'NOT_ACTIVE'
  | 'SUBSCRIBED'
  | 'UNCONFIRMED'
  | 'UNSUBSCRIBED';

/** This enumeration defines the entity type. */
export type UrlRewriteEntityTypeEnum =
  | 'CATEGORY'
  | 'CMS_PAGE'
  | 'PRODUCT';

/** A list of possible error types. */
export type WishListUserInputErrorType =
  | 'PRODUCT_NOT_FOUND'
  | 'UNDEFINED';

/** Defines the items to add to a wish list. */
export type WishlistItemInput = {
  /** An array of options that the customer entered. */
  entered_options?: Array<EnteredOptionInput | null | undefined> | null | undefined;
  /** For complex product types, the SKU of the parent product. */
  parent_sku?: string | null | undefined;
  /** The amount or number of items to add. */
  quantity: number;
  /** An array of strings corresponding to options the customer selected. */
  selected_options?: Array<string | number | null | undefined> | null | undefined;
  /** The SKU of the product to add. For complex product types, specify the child product SKU. */
  sku: string;
};

export type CartFieldsFragment = { total_quantity: number, applied_coupons: Array<{ code: string } | null> | null, itemsV2: { items: Array<
      | { uid: string, quantity: number, not_available_message: string | null, bundle_options: Array<{ label: string, values: Array<{ label: string, quantity: number } | null> } | null>, customizable_options: Array<{ label: string, values: Array<{ label: string, value: string } | null> } | null>, errors: Array<{ message: string } | null> | null, product:
          | { sku: string | null, name: string | null, url_key: string | null, small_image: { url: string | null, label: string | null } | null }
          | { sku: string | null, name: string | null, url_key: string | null, small_image: { url: string | null, label: string | null } | null }
          | { sku: string | null, name: string | null, url_key: string | null, small_image: { url: string | null, label: string | null } | null }
          | { sku: string | null, name: string | null, url_key: string | null, small_image: { url: string | null, label: string | null } | null }
          | { sku: string | null, name: string | null, url_key: string | null, small_image: { url: string | null, label: string | null } | null }
          | { sku: string | null, name: string | null, url_key: string | null, small_image: { url: string | null, label: string | null } | null }
        , prices: { price_including_tax: { value: number | null }, row_total_including_tax: { value: number | null } } | null }
      | { uid: string, quantity: number, not_available_message: string | null, configurable_options: Array<{ option_label: string, value_label: string } | null>, configured_variant:
          | { sku: string | null, small_image: { url: string | null, label: string | null } | null }
          | { sku: string | null, small_image: { url: string | null, label: string | null } | null }
          | { sku: string | null, small_image: { url: string | null, label: string | null } | null }
          | { sku: string | null, small_image: { url: string | null, label: string | null } | null }
          | { sku: string | null, small_image: { url: string | null, label: string | null } | null }
          | { sku: string | null, small_image: { url: string | null, label: string | null } | null }
        , customizable_options: Array<{ label: string, values: Array<{ label: string, value: string } | null> } | null>, errors: Array<{ message: string } | null> | null, product:
          | { sku: string | null, name: string | null, url_key: string | null, small_image: { url: string | null, label: string | null } | null }
          | { sku: string | null, name: string | null, url_key: string | null, small_image: { url: string | null, label: string | null } | null }
          | { sku: string | null, name: string | null, url_key: string | null, small_image: { url: string | null, label: string | null } | null }
          | { sku: string | null, name: string | null, url_key: string | null, small_image: { url: string | null, label: string | null } | null }
          | { sku: string | null, name: string | null, url_key: string | null, small_image: { url: string | null, label: string | null } | null }
          | { sku: string | null, name: string | null, url_key: string | null, small_image: { url: string | null, label: string | null } | null }
        , prices: { price_including_tax: { value: number | null }, row_total_including_tax: { value: number | null } } | null }
      | { uid: string, quantity: number, not_available_message: string | null, links: Array<{ title: string | null } | null> | null, customizable_options: Array<{ label: string, values: Array<{ label: string, value: string } | null> } | null>, errors: Array<{ message: string } | null> | null, product:
          | { sku: string | null, name: string | null, url_key: string | null, small_image: { url: string | null, label: string | null } | null }
          | { sku: string | null, name: string | null, url_key: string | null, small_image: { url: string | null, label: string | null } | null }
          | { sku: string | null, name: string | null, url_key: string | null, small_image: { url: string | null, label: string | null } | null }
          | { sku: string | null, name: string | null, url_key: string | null, small_image: { url: string | null, label: string | null } | null }
          | { sku: string | null, name: string | null, url_key: string | null, small_image: { url: string | null, label: string | null } | null }
          | { sku: string | null, name: string | null, url_key: string | null, small_image: { url: string | null, label: string | null } | null }
        , prices: { price_including_tax: { value: number | null }, row_total_including_tax: { value: number | null } } | null }
      | { uid: string, quantity: number, not_available_message: string | null, customizable_options: Array<{ label: string, values: Array<{ label: string, value: string } | null> } | null>, errors: Array<{ message: string } | null> | null, product:
          | { sku: string | null, name: string | null, url_key: string | null, small_image: { url: string | null, label: string | null } | null }
          | { sku: string | null, name: string | null, url_key: string | null, small_image: { url: string | null, label: string | null } | null }
          | { sku: string | null, name: string | null, url_key: string | null, small_image: { url: string | null, label: string | null } | null }
          | { sku: string | null, name: string | null, url_key: string | null, small_image: { url: string | null, label: string | null } | null }
          | { sku: string | null, name: string | null, url_key: string | null, small_image: { url: string | null, label: string | null } | null }
          | { sku: string | null, name: string | null, url_key: string | null, small_image: { url: string | null, label: string | null } | null }
        , prices: { price_including_tax: { value: number | null }, row_total_including_tax: { value: number | null } } | null }
      | { uid: string, quantity: number, not_available_message: string | null, customizable_options: Array<{ label: string, values: Array<{ label: string, value: string } | null> } | null>, errors: Array<{ message: string } | null> | null, product:
          | { sku: string | null, name: string | null, url_key: string | null, small_image: { url: string | null, label: string | null } | null }
          | { sku: string | null, name: string | null, url_key: string | null, small_image: { url: string | null, label: string | null } | null }
          | { sku: string | null, name: string | null, url_key: string | null, small_image: { url: string | null, label: string | null } | null }
          | { sku: string | null, name: string | null, url_key: string | null, small_image: { url: string | null, label: string | null } | null }
          | { sku: string | null, name: string | null, url_key: string | null, small_image: { url: string | null, label: string | null } | null }
          | { sku: string | null, name: string | null, url_key: string | null, small_image: { url: string | null, label: string | null } | null }
        , prices: { price_including_tax: { value: number | null }, row_total_including_tax: { value: number | null } } | null }
     | null> } | null, prices: { subtotal_including_tax: { value: number | null } | null, discounts: Array<{ label: string, amount: { value: number | null } } | null> | null, grand_total: { value: number | null } | null } | null };

export type CartQueryVariables = Exact<{
  cartId: string;
}>;


export type CartQuery = { cart: { total_quantity: number, applied_coupons: Array<{ code: string } | null> | null, itemsV2: { items: Array<
        | { uid: string, quantity: number, not_available_message: string | null, bundle_options: Array<{ label: string, values: Array<{ label: string, quantity: number } | null> } | null>, customizable_options: Array<{ label: string, values: Array<{ label: string, value: string } | null> } | null>, errors: Array<{ message: string } | null> | null, product:
            | { sku: string | null, name: string | null, url_key: string | null, small_image: { url: string | null, label: string | null } | null }
            | { sku: string | null, name: string | null, url_key: string | null, small_image: { url: string | null, label: string | null } | null }
            | { sku: string | null, name: string | null, url_key: string | null, small_image: { url: string | null, label: string | null } | null }
            | { sku: string | null, name: string | null, url_key: string | null, small_image: { url: string | null, label: string | null } | null }
            | { sku: string | null, name: string | null, url_key: string | null, small_image: { url: string | null, label: string | null } | null }
            | { sku: string | null, name: string | null, url_key: string | null, small_image: { url: string | null, label: string | null } | null }
          , prices: { price_including_tax: { value: number | null }, row_total_including_tax: { value: number | null } } | null }
        | { uid: string, quantity: number, not_available_message: string | null, configurable_options: Array<{ option_label: string, value_label: string } | null>, configured_variant:
            | { sku: string | null, small_image: { url: string | null, label: string | null } | null }
            | { sku: string | null, small_image: { url: string | null, label: string | null } | null }
            | { sku: string | null, small_image: { url: string | null, label: string | null } | null }
            | { sku: string | null, small_image: { url: string | null, label: string | null } | null }
            | { sku: string | null, small_image: { url: string | null, label: string | null } | null }
            | { sku: string | null, small_image: { url: string | null, label: string | null } | null }
          , customizable_options: Array<{ label: string, values: Array<{ label: string, value: string } | null> } | null>, errors: Array<{ message: string } | null> | null, product:
            | { sku: string | null, name: string | null, url_key: string | null, small_image: { url: string | null, label: string | null } | null }
            | { sku: string | null, name: string | null, url_key: string | null, small_image: { url: string | null, label: string | null } | null }
            | { sku: string | null, name: string | null, url_key: string | null, small_image: { url: string | null, label: string | null } | null }
            | { sku: string | null, name: string | null, url_key: string | null, small_image: { url: string | null, label: string | null } | null }
            | { sku: string | null, name: string | null, url_key: string | null, small_image: { url: string | null, label: string | null } | null }
            | { sku: string | null, name: string | null, url_key: string | null, small_image: { url: string | null, label: string | null } | null }
          , prices: { price_including_tax: { value: number | null }, row_total_including_tax: { value: number | null } } | null }
        | { uid: string, quantity: number, not_available_message: string | null, links: Array<{ title: string | null } | null> | null, customizable_options: Array<{ label: string, values: Array<{ label: string, value: string } | null> } | null>, errors: Array<{ message: string } | null> | null, product:
            | { sku: string | null, name: string | null, url_key: string | null, small_image: { url: string | null, label: string | null } | null }
            | { sku: string | null, name: string | null, url_key: string | null, small_image: { url: string | null, label: string | null } | null }
            | { sku: string | null, name: string | null, url_key: string | null, small_image: { url: string | null, label: string | null } | null }
            | { sku: string | null, name: string | null, url_key: string | null, small_image: { url: string | null, label: string | null } | null }
            | { sku: string | null, name: string | null, url_key: string | null, small_image: { url: string | null, label: string | null } | null }
            | { sku: string | null, name: string | null, url_key: string | null, small_image: { url: string | null, label: string | null } | null }
          , prices: { price_including_tax: { value: number | null }, row_total_including_tax: { value: number | null } } | null }
        | { uid: string, quantity: number, not_available_message: string | null, customizable_options: Array<{ label: string, values: Array<{ label: string, value: string } | null> } | null>, errors: Array<{ message: string } | null> | null, product:
            | { sku: string | null, name: string | null, url_key: string | null, small_image: { url: string | null, label: string | null } | null }
            | { sku: string | null, name: string | null, url_key: string | null, small_image: { url: string | null, label: string | null } | null }
            | { sku: string | null, name: string | null, url_key: string | null, small_image: { url: string | null, label: string | null } | null }
            | { sku: string | null, name: string | null, url_key: string | null, small_image: { url: string | null, label: string | null } | null }
            | { sku: string | null, name: string | null, url_key: string | null, small_image: { url: string | null, label: string | null } | null }
            | { sku: string | null, name: string | null, url_key: string | null, small_image: { url: string | null, label: string | null } | null }
          , prices: { price_including_tax: { value: number | null }, row_total_including_tax: { value: number | null } } | null }
        | { uid: string, quantity: number, not_available_message: string | null, customizable_options: Array<{ label: string, values: Array<{ label: string, value: string } | null> } | null>, errors: Array<{ message: string } | null> | null, product:
            | { sku: string | null, name: string | null, url_key: string | null, small_image: { url: string | null, label: string | null } | null }
            | { sku: string | null, name: string | null, url_key: string | null, small_image: { url: string | null, label: string | null } | null }
            | { sku: string | null, name: string | null, url_key: string | null, small_image: { url: string | null, label: string | null } | null }
            | { sku: string | null, name: string | null, url_key: string | null, small_image: { url: string | null, label: string | null } | null }
            | { sku: string | null, name: string | null, url_key: string | null, small_image: { url: string | null, label: string | null } | null }
            | { sku: string | null, name: string | null, url_key: string | null, small_image: { url: string | null, label: string | null } | null }
          , prices: { price_including_tax: { value: number | null }, row_total_including_tax: { value: number | null } } | null }
       | null> } | null, prices: { subtotal_including_tax: { value: number | null } | null, discounts: Array<{ label: string, amount: { value: number | null } } | null> | null, grand_total: { value: number | null } | null } | null } | null };

export type CartQuantityQueryVariables = Exact<{
  cartId: string;
}>;


export type CartQuantityQuery = { cart: { total_quantity: number, itemsV2: { total_count: number } | null } | null };

export type CustomerCartIdQueryVariables = Exact<{ [key: string]: never; }>;


export type CustomerCartIdQuery = { customerCart: { id: string } };

export type CreateGuestCartMutationVariables = Exact<{ [key: string]: never; }>;


export type CreateGuestCartMutation = { createGuestCart: { cart: { id: string } | null } | null };

export type MergeCartsMutationVariables = Exact<{
  source: string;
  destination: string;
}>;


export type MergeCartsMutation = { mergeCarts: { id: string } };

export type AddToCartMutationVariables = Exact<{
  cartId: string;
  items: Array<CartItemInput> | CartItemInput;
}>;


export type AddToCartMutation = { addProductsToCart: { user_errors: Array<
      | { message: string }
      | { message: string }
     | null>, cart: { total_quantity: number, applied_coupons: Array<{ code: string } | null> | null, itemsV2: { items: Array<
          | { uid: string, quantity: number, not_available_message: string | null, bundle_options: Array<{ label: string, values: Array<{ label: string, quantity: number } | null> } | null>, customizable_options: Array<{ label: string, values: Array<{ label: string, value: string } | null> } | null>, errors: Array<{ message: string } | null> | null, product:
              | { sku: string | null, name: string | null, url_key: string | null, small_image: { url: string | null, label: string | null } | null }
              | { sku: string | null, name: string | null, url_key: string | null, small_image: { url: string | null, label: string | null } | null }
              | { sku: string | null, name: string | null, url_key: string | null, small_image: { url: string | null, label: string | null } | null }
              | { sku: string | null, name: string | null, url_key: string | null, small_image: { url: string | null, label: string | null } | null }
              | { sku: string | null, name: string | null, url_key: string | null, small_image: { url: string | null, label: string | null } | null }
              | { sku: string | null, name: string | null, url_key: string | null, small_image: { url: string | null, label: string | null } | null }
            , prices: { price_including_tax: { value: number | null }, row_total_including_tax: { value: number | null } } | null }
          | { uid: string, quantity: number, not_available_message: string | null, configurable_options: Array<{ option_label: string, value_label: string } | null>, configured_variant:
              | { sku: string | null, small_image: { url: string | null, label: string | null } | null }
              | { sku: string | null, small_image: { url: string | null, label: string | null } | null }
              | { sku: string | null, small_image: { url: string | null, label: string | null } | null }
              | { sku: string | null, small_image: { url: string | null, label: string | null } | null }
              | { sku: string | null, small_image: { url: string | null, label: string | null } | null }
              | { sku: string | null, small_image: { url: string | null, label: string | null } | null }
            , customizable_options: Array<{ label: string, values: Array<{ label: string, value: string } | null> } | null>, errors: Array<{ message: string } | null> | null, product:
              | { sku: string | null, name: string | null, url_key: string | null, small_image: { url: string | null, label: string | null } | null }
              | { sku: string | null, name: string | null, url_key: string | null, small_image: { url: string | null, label: string | null } | null }
              | { sku: string | null, name: string | null, url_key: string | null, small_image: { url: string | null, label: string | null } | null }
              | { sku: string | null, name: string | null, url_key: string | null, small_image: { url: string | null, label: string | null } | null }
              | { sku: string | null, name: string | null, url_key: string | null, small_image: { url: string | null, label: string | null } | null }
              | { sku: string | null, name: string | null, url_key: string | null, small_image: { url: string | null, label: string | null } | null }
            , prices: { price_including_tax: { value: number | null }, row_total_including_tax: { value: number | null } } | null }
          | { uid: string, quantity: number, not_available_message: string | null, links: Array<{ title: string | null } | null> | null, customizable_options: Array<{ label: string, values: Array<{ label: string, value: string } | null> } | null>, errors: Array<{ message: string } | null> | null, product:
              | { sku: string | null, name: string | null, url_key: string | null, small_image: { url: string | null, label: string | null } | null }
              | { sku: string | null, name: string | null, url_key: string | null, small_image: { url: string | null, label: string | null } | null }
              | { sku: string | null, name: string | null, url_key: string | null, small_image: { url: string | null, label: string | null } | null }
              | { sku: string | null, name: string | null, url_key: string | null, small_image: { url: string | null, label: string | null } | null }
              | { sku: string | null, name: string | null, url_key: string | null, small_image: { url: string | null, label: string | null } | null }
              | { sku: string | null, name: string | null, url_key: string | null, small_image: { url: string | null, label: string | null } | null }
            , prices: { price_including_tax: { value: number | null }, row_total_including_tax: { value: number | null } } | null }
          | { uid: string, quantity: number, not_available_message: string | null, customizable_options: Array<{ label: string, values: Array<{ label: string, value: string } | null> } | null>, errors: Array<{ message: string } | null> | null, product:
              | { sku: string | null, name: string | null, url_key: string | null, small_image: { url: string | null, label: string | null } | null }
              | { sku: string | null, name: string | null, url_key: string | null, small_image: { url: string | null, label: string | null } | null }
              | { sku: string | null, name: string | null, url_key: string | null, small_image: { url: string | null, label: string | null } | null }
              | { sku: string | null, name: string | null, url_key: string | null, small_image: { url: string | null, label: string | null } | null }
              | { sku: string | null, name: string | null, url_key: string | null, small_image: { url: string | null, label: string | null } | null }
              | { sku: string | null, name: string | null, url_key: string | null, small_image: { url: string | null, label: string | null } | null }
            , prices: { price_including_tax: { value: number | null }, row_total_including_tax: { value: number | null } } | null }
          | { uid: string, quantity: number, not_available_message: string | null, customizable_options: Array<{ label: string, values: Array<{ label: string, value: string } | null> } | null>, errors: Array<{ message: string } | null> | null, product:
              | { sku: string | null, name: string | null, url_key: string | null, small_image: { url: string | null, label: string | null } | null }
              | { sku: string | null, name: string | null, url_key: string | null, small_image: { url: string | null, label: string | null } | null }
              | { sku: string | null, name: string | null, url_key: string | null, small_image: { url: string | null, label: string | null } | null }
              | { sku: string | null, name: string | null, url_key: string | null, small_image: { url: string | null, label: string | null } | null }
              | { sku: string | null, name: string | null, url_key: string | null, small_image: { url: string | null, label: string | null } | null }
              | { sku: string | null, name: string | null, url_key: string | null, small_image: { url: string | null, label: string | null } | null }
            , prices: { price_including_tax: { value: number | null }, row_total_including_tax: { value: number | null } } | null }
         | null> } | null, prices: { subtotal_including_tax: { value: number | null } | null, discounts: Array<{ label: string, amount: { value: number | null } } | null> | null, grand_total: { value: number | null } | null } | null } } | null };

export type UpdateCartLineMutationVariables = Exact<{
  cartId: string;
  uid: string | number;
  quantity: number;
}>;


export type UpdateCartLineMutation = { updateCartItems: { cart: { total_quantity: number, applied_coupons: Array<{ code: string } | null> | null, itemsV2: { items: Array<
          | { uid: string, quantity: number, not_available_message: string | null, bundle_options: Array<{ label: string, values: Array<{ label: string, quantity: number } | null> } | null>, customizable_options: Array<{ label: string, values: Array<{ label: string, value: string } | null> } | null>, errors: Array<{ message: string } | null> | null, product:
              | { sku: string | null, name: string | null, url_key: string | null, small_image: { url: string | null, label: string | null } | null }
              | { sku: string | null, name: string | null, url_key: string | null, small_image: { url: string | null, label: string | null } | null }
              | { sku: string | null, name: string | null, url_key: string | null, small_image: { url: string | null, label: string | null } | null }
              | { sku: string | null, name: string | null, url_key: string | null, small_image: { url: string | null, label: string | null } | null }
              | { sku: string | null, name: string | null, url_key: string | null, small_image: { url: string | null, label: string | null } | null }
              | { sku: string | null, name: string | null, url_key: string | null, small_image: { url: string | null, label: string | null } | null }
            , prices: { price_including_tax: { value: number | null }, row_total_including_tax: { value: number | null } } | null }
          | { uid: string, quantity: number, not_available_message: string | null, configurable_options: Array<{ option_label: string, value_label: string } | null>, configured_variant:
              | { sku: string | null, small_image: { url: string | null, label: string | null } | null }
              | { sku: string | null, small_image: { url: string | null, label: string | null } | null }
              | { sku: string | null, small_image: { url: string | null, label: string | null } | null }
              | { sku: string | null, small_image: { url: string | null, label: string | null } | null }
              | { sku: string | null, small_image: { url: string | null, label: string | null } | null }
              | { sku: string | null, small_image: { url: string | null, label: string | null } | null }
            , customizable_options: Array<{ label: string, values: Array<{ label: string, value: string } | null> } | null>, errors: Array<{ message: string } | null> | null, product:
              | { sku: string | null, name: string | null, url_key: string | null, small_image: { url: string | null, label: string | null } | null }
              | { sku: string | null, name: string | null, url_key: string | null, small_image: { url: string | null, label: string | null } | null }
              | { sku: string | null, name: string | null, url_key: string | null, small_image: { url: string | null, label: string | null } | null }
              | { sku: string | null, name: string | null, url_key: string | null, small_image: { url: string | null, label: string | null } | null }
              | { sku: string | null, name: string | null, url_key: string | null, small_image: { url: string | null, label: string | null } | null }
              | { sku: string | null, name: string | null, url_key: string | null, small_image: { url: string | null, label: string | null } | null }
            , prices: { price_including_tax: { value: number | null }, row_total_including_tax: { value: number | null } } | null }
          | { uid: string, quantity: number, not_available_message: string | null, links: Array<{ title: string | null } | null> | null, customizable_options: Array<{ label: string, values: Array<{ label: string, value: string } | null> } | null>, errors: Array<{ message: string } | null> | null, product:
              | { sku: string | null, name: string | null, url_key: string | null, small_image: { url: string | null, label: string | null } | null }
              | { sku: string | null, name: string | null, url_key: string | null, small_image: { url: string | null, label: string | null } | null }
              | { sku: string | null, name: string | null, url_key: string | null, small_image: { url: string | null, label: string | null } | null }
              | { sku: string | null, name: string | null, url_key: string | null, small_image: { url: string | null, label: string | null } | null }
              | { sku: string | null, name: string | null, url_key: string | null, small_image: { url: string | null, label: string | null } | null }
              | { sku: string | null, name: string | null, url_key: string | null, small_image: { url: string | null, label: string | null } | null }
            , prices: { price_including_tax: { value: number | null }, row_total_including_tax: { value: number | null } } | null }
          | { uid: string, quantity: number, not_available_message: string | null, customizable_options: Array<{ label: string, values: Array<{ label: string, value: string } | null> } | null>, errors: Array<{ message: string } | null> | null, product:
              | { sku: string | null, name: string | null, url_key: string | null, small_image: { url: string | null, label: string | null } | null }
              | { sku: string | null, name: string | null, url_key: string | null, small_image: { url: string | null, label: string | null } | null }
              | { sku: string | null, name: string | null, url_key: string | null, small_image: { url: string | null, label: string | null } | null }
              | { sku: string | null, name: string | null, url_key: string | null, small_image: { url: string | null, label: string | null } | null }
              | { sku: string | null, name: string | null, url_key: string | null, small_image: { url: string | null, label: string | null } | null }
              | { sku: string | null, name: string | null, url_key: string | null, small_image: { url: string | null, label: string | null } | null }
            , prices: { price_including_tax: { value: number | null }, row_total_including_tax: { value: number | null } } | null }
          | { uid: string, quantity: number, not_available_message: string | null, customizable_options: Array<{ label: string, values: Array<{ label: string, value: string } | null> } | null>, errors: Array<{ message: string } | null> | null, product:
              | { sku: string | null, name: string | null, url_key: string | null, small_image: { url: string | null, label: string | null } | null }
              | { sku: string | null, name: string | null, url_key: string | null, small_image: { url: string | null, label: string | null } | null }
              | { sku: string | null, name: string | null, url_key: string | null, small_image: { url: string | null, label: string | null } | null }
              | { sku: string | null, name: string | null, url_key: string | null, small_image: { url: string | null, label: string | null } | null }
              | { sku: string | null, name: string | null, url_key: string | null, small_image: { url: string | null, label: string | null } | null }
              | { sku: string | null, name: string | null, url_key: string | null, small_image: { url: string | null, label: string | null } | null }
            , prices: { price_including_tax: { value: number | null }, row_total_including_tax: { value: number | null } } | null }
         | null> } | null, prices: { subtotal_including_tax: { value: number | null } | null, discounts: Array<{ label: string, amount: { value: number | null } } | null> | null, grand_total: { value: number | null } | null } | null } } | null };

export type RemoveCartLineMutationVariables = Exact<{
  cartId: string;
  uid: string | number;
}>;


export type RemoveCartLineMutation = { removeItemFromCart: { cart: { total_quantity: number, applied_coupons: Array<{ code: string } | null> | null, itemsV2: { items: Array<
          | { uid: string, quantity: number, not_available_message: string | null, bundle_options: Array<{ label: string, values: Array<{ label: string, quantity: number } | null> } | null>, customizable_options: Array<{ label: string, values: Array<{ label: string, value: string } | null> } | null>, errors: Array<{ message: string } | null> | null, product:
              | { sku: string | null, name: string | null, url_key: string | null, small_image: { url: string | null, label: string | null } | null }
              | { sku: string | null, name: string | null, url_key: string | null, small_image: { url: string | null, label: string | null } | null }
              | { sku: string | null, name: string | null, url_key: string | null, small_image: { url: string | null, label: string | null } | null }
              | { sku: string | null, name: string | null, url_key: string | null, small_image: { url: string | null, label: string | null } | null }
              | { sku: string | null, name: string | null, url_key: string | null, small_image: { url: string | null, label: string | null } | null }
              | { sku: string | null, name: string | null, url_key: string | null, small_image: { url: string | null, label: string | null } | null }
            , prices: { price_including_tax: { value: number | null }, row_total_including_tax: { value: number | null } } | null }
          | { uid: string, quantity: number, not_available_message: string | null, configurable_options: Array<{ option_label: string, value_label: string } | null>, configured_variant:
              | { sku: string | null, small_image: { url: string | null, label: string | null } | null }
              | { sku: string | null, small_image: { url: string | null, label: string | null } | null }
              | { sku: string | null, small_image: { url: string | null, label: string | null } | null }
              | { sku: string | null, small_image: { url: string | null, label: string | null } | null }
              | { sku: string | null, small_image: { url: string | null, label: string | null } | null }
              | { sku: string | null, small_image: { url: string | null, label: string | null } | null }
            , customizable_options: Array<{ label: string, values: Array<{ label: string, value: string } | null> } | null>, errors: Array<{ message: string } | null> | null, product:
              | { sku: string | null, name: string | null, url_key: string | null, small_image: { url: string | null, label: string | null } | null }
              | { sku: string | null, name: string | null, url_key: string | null, small_image: { url: string | null, label: string | null } | null }
              | { sku: string | null, name: string | null, url_key: string | null, small_image: { url: string | null, label: string | null } | null }
              | { sku: string | null, name: string | null, url_key: string | null, small_image: { url: string | null, label: string | null } | null }
              | { sku: string | null, name: string | null, url_key: string | null, small_image: { url: string | null, label: string | null } | null }
              | { sku: string | null, name: string | null, url_key: string | null, small_image: { url: string | null, label: string | null } | null }
            , prices: { price_including_tax: { value: number | null }, row_total_including_tax: { value: number | null } } | null }
          | { uid: string, quantity: number, not_available_message: string | null, links: Array<{ title: string | null } | null> | null, customizable_options: Array<{ label: string, values: Array<{ label: string, value: string } | null> } | null>, errors: Array<{ message: string } | null> | null, product:
              | { sku: string | null, name: string | null, url_key: string | null, small_image: { url: string | null, label: string | null } | null }
              | { sku: string | null, name: string | null, url_key: string | null, small_image: { url: string | null, label: string | null } | null }
              | { sku: string | null, name: string | null, url_key: string | null, small_image: { url: string | null, label: string | null } | null }
              | { sku: string | null, name: string | null, url_key: string | null, small_image: { url: string | null, label: string | null } | null }
              | { sku: string | null, name: string | null, url_key: string | null, small_image: { url: string | null, label: string | null } | null }
              | { sku: string | null, name: string | null, url_key: string | null, small_image: { url: string | null, label: string | null } | null }
            , prices: { price_including_tax: { value: number | null }, row_total_including_tax: { value: number | null } } | null }
          | { uid: string, quantity: number, not_available_message: string | null, customizable_options: Array<{ label: string, values: Array<{ label: string, value: string } | null> } | null>, errors: Array<{ message: string } | null> | null, product:
              | { sku: string | null, name: string | null, url_key: string | null, small_image: { url: string | null, label: string | null } | null }
              | { sku: string | null, name: string | null, url_key: string | null, small_image: { url: string | null, label: string | null } | null }
              | { sku: string | null, name: string | null, url_key: string | null, small_image: { url: string | null, label: string | null } | null }
              | { sku: string | null, name: string | null, url_key: string | null, small_image: { url: string | null, label: string | null } | null }
              | { sku: string | null, name: string | null, url_key: string | null, small_image: { url: string | null, label: string | null } | null }
              | { sku: string | null, name: string | null, url_key: string | null, small_image: { url: string | null, label: string | null } | null }
            , prices: { price_including_tax: { value: number | null }, row_total_including_tax: { value: number | null } } | null }
          | { uid: string, quantity: number, not_available_message: string | null, customizable_options: Array<{ label: string, values: Array<{ label: string, value: string } | null> } | null>, errors: Array<{ message: string } | null> | null, product:
              | { sku: string | null, name: string | null, url_key: string | null, small_image: { url: string | null, label: string | null } | null }
              | { sku: string | null, name: string | null, url_key: string | null, small_image: { url: string | null, label: string | null } | null }
              | { sku: string | null, name: string | null, url_key: string | null, small_image: { url: string | null, label: string | null } | null }
              | { sku: string | null, name: string | null, url_key: string | null, small_image: { url: string | null, label: string | null } | null }
              | { sku: string | null, name: string | null, url_key: string | null, small_image: { url: string | null, label: string | null } | null }
              | { sku: string | null, name: string | null, url_key: string | null, small_image: { url: string | null, label: string | null } | null }
            , prices: { price_including_tax: { value: number | null }, row_total_including_tax: { value: number | null } } | null }
         | null> } | null, prices: { subtotal_including_tax: { value: number | null } | null, discounts: Array<{ label: string, amount: { value: number | null } } | null> | null, grand_total: { value: number | null } | null } | null } } | null };

export type ApplyCouponMutationVariables = Exact<{
  cartId: string;
  code: string;
}>;


export type ApplyCouponMutation = { applyCouponToCart: { cart: { total_quantity: number, applied_coupons: Array<{ code: string } | null> | null, itemsV2: { items: Array<
          | { uid: string, quantity: number, not_available_message: string | null, bundle_options: Array<{ label: string, values: Array<{ label: string, quantity: number } | null> } | null>, customizable_options: Array<{ label: string, values: Array<{ label: string, value: string } | null> } | null>, errors: Array<{ message: string } | null> | null, product:
              | { sku: string | null, name: string | null, url_key: string | null, small_image: { url: string | null, label: string | null } | null }
              | { sku: string | null, name: string | null, url_key: string | null, small_image: { url: string | null, label: string | null } | null }
              | { sku: string | null, name: string | null, url_key: string | null, small_image: { url: string | null, label: string | null } | null }
              | { sku: string | null, name: string | null, url_key: string | null, small_image: { url: string | null, label: string | null } | null }
              | { sku: string | null, name: string | null, url_key: string | null, small_image: { url: string | null, label: string | null } | null }
              | { sku: string | null, name: string | null, url_key: string | null, small_image: { url: string | null, label: string | null } | null }
            , prices: { price_including_tax: { value: number | null }, row_total_including_tax: { value: number | null } } | null }
          | { uid: string, quantity: number, not_available_message: string | null, configurable_options: Array<{ option_label: string, value_label: string } | null>, configured_variant:
              | { sku: string | null, small_image: { url: string | null, label: string | null } | null }
              | { sku: string | null, small_image: { url: string | null, label: string | null } | null }
              | { sku: string | null, small_image: { url: string | null, label: string | null } | null }
              | { sku: string | null, small_image: { url: string | null, label: string | null } | null }
              | { sku: string | null, small_image: { url: string | null, label: string | null } | null }
              | { sku: string | null, small_image: { url: string | null, label: string | null } | null }
            , customizable_options: Array<{ label: string, values: Array<{ label: string, value: string } | null> } | null>, errors: Array<{ message: string } | null> | null, product:
              | { sku: string | null, name: string | null, url_key: string | null, small_image: { url: string | null, label: string | null } | null }
              | { sku: string | null, name: string | null, url_key: string | null, small_image: { url: string | null, label: string | null } | null }
              | { sku: string | null, name: string | null, url_key: string | null, small_image: { url: string | null, label: string | null } | null }
              | { sku: string | null, name: string | null, url_key: string | null, small_image: { url: string | null, label: string | null } | null }
              | { sku: string | null, name: string | null, url_key: string | null, small_image: { url: string | null, label: string | null } | null }
              | { sku: string | null, name: string | null, url_key: string | null, small_image: { url: string | null, label: string | null } | null }
            , prices: { price_including_tax: { value: number | null }, row_total_including_tax: { value: number | null } } | null }
          | { uid: string, quantity: number, not_available_message: string | null, links: Array<{ title: string | null } | null> | null, customizable_options: Array<{ label: string, values: Array<{ label: string, value: string } | null> } | null>, errors: Array<{ message: string } | null> | null, product:
              | { sku: string | null, name: string | null, url_key: string | null, small_image: { url: string | null, label: string | null } | null }
              | { sku: string | null, name: string | null, url_key: string | null, small_image: { url: string | null, label: string | null } | null }
              | { sku: string | null, name: string | null, url_key: string | null, small_image: { url: string | null, label: string | null } | null }
              | { sku: string | null, name: string | null, url_key: string | null, small_image: { url: string | null, label: string | null } | null }
              | { sku: string | null, name: string | null, url_key: string | null, small_image: { url: string | null, label: string | null } | null }
              | { sku: string | null, name: string | null, url_key: string | null, small_image: { url: string | null, label: string | null } | null }
            , prices: { price_including_tax: { value: number | null }, row_total_including_tax: { value: number | null } } | null }
          | { uid: string, quantity: number, not_available_message: string | null, customizable_options: Array<{ label: string, values: Array<{ label: string, value: string } | null> } | null>, errors: Array<{ message: string } | null> | null, product:
              | { sku: string | null, name: string | null, url_key: string | null, small_image: { url: string | null, label: string | null } | null }
              | { sku: string | null, name: string | null, url_key: string | null, small_image: { url: string | null, label: string | null } | null }
              | { sku: string | null, name: string | null, url_key: string | null, small_image: { url: string | null, label: string | null } | null }
              | { sku: string | null, name: string | null, url_key: string | null, small_image: { url: string | null, label: string | null } | null }
              | { sku: string | null, name: string | null, url_key: string | null, small_image: { url: string | null, label: string | null } | null }
              | { sku: string | null, name: string | null, url_key: string | null, small_image: { url: string | null, label: string | null } | null }
            , prices: { price_including_tax: { value: number | null }, row_total_including_tax: { value: number | null } } | null }
          | { uid: string, quantity: number, not_available_message: string | null, customizable_options: Array<{ label: string, values: Array<{ label: string, value: string } | null> } | null>, errors: Array<{ message: string } | null> | null, product:
              | { sku: string | null, name: string | null, url_key: string | null, small_image: { url: string | null, label: string | null } | null }
              | { sku: string | null, name: string | null, url_key: string | null, small_image: { url: string | null, label: string | null } | null }
              | { sku: string | null, name: string | null, url_key: string | null, small_image: { url: string | null, label: string | null } | null }
              | { sku: string | null, name: string | null, url_key: string | null, small_image: { url: string | null, label: string | null } | null }
              | { sku: string | null, name: string | null, url_key: string | null, small_image: { url: string | null, label: string | null } | null }
              | { sku: string | null, name: string | null, url_key: string | null, small_image: { url: string | null, label: string | null } | null }
            , prices: { price_including_tax: { value: number | null }, row_total_including_tax: { value: number | null } } | null }
         | null> } | null, prices: { subtotal_including_tax: { value: number | null } | null, discounts: Array<{ label: string, amount: { value: number | null } } | null> | null, grand_total: { value: number | null } | null } | null } } | null };

export type RemoveCouponMutationVariables = Exact<{
  cartId: string;
}>;


export type RemoveCouponMutation = { removeCouponFromCart: { cart: { total_quantity: number, applied_coupons: Array<{ code: string } | null> | null, itemsV2: { items: Array<
          | { uid: string, quantity: number, not_available_message: string | null, bundle_options: Array<{ label: string, values: Array<{ label: string, quantity: number } | null> } | null>, customizable_options: Array<{ label: string, values: Array<{ label: string, value: string } | null> } | null>, errors: Array<{ message: string } | null> | null, product:
              | { sku: string | null, name: string | null, url_key: string | null, small_image: { url: string | null, label: string | null } | null }
              | { sku: string | null, name: string | null, url_key: string | null, small_image: { url: string | null, label: string | null } | null }
              | { sku: string | null, name: string | null, url_key: string | null, small_image: { url: string | null, label: string | null } | null }
              | { sku: string | null, name: string | null, url_key: string | null, small_image: { url: string | null, label: string | null } | null }
              | { sku: string | null, name: string | null, url_key: string | null, small_image: { url: string | null, label: string | null } | null }
              | { sku: string | null, name: string | null, url_key: string | null, small_image: { url: string | null, label: string | null } | null }
            , prices: { price_including_tax: { value: number | null }, row_total_including_tax: { value: number | null } } | null }
          | { uid: string, quantity: number, not_available_message: string | null, configurable_options: Array<{ option_label: string, value_label: string } | null>, configured_variant:
              | { sku: string | null, small_image: { url: string | null, label: string | null } | null }
              | { sku: string | null, small_image: { url: string | null, label: string | null } | null }
              | { sku: string | null, small_image: { url: string | null, label: string | null } | null }
              | { sku: string | null, small_image: { url: string | null, label: string | null } | null }
              | { sku: string | null, small_image: { url: string | null, label: string | null } | null }
              | { sku: string | null, small_image: { url: string | null, label: string | null } | null }
            , customizable_options: Array<{ label: string, values: Array<{ label: string, value: string } | null> } | null>, errors: Array<{ message: string } | null> | null, product:
              | { sku: string | null, name: string | null, url_key: string | null, small_image: { url: string | null, label: string | null } | null }
              | { sku: string | null, name: string | null, url_key: string | null, small_image: { url: string | null, label: string | null } | null }
              | { sku: string | null, name: string | null, url_key: string | null, small_image: { url: string | null, label: string | null } | null }
              | { sku: string | null, name: string | null, url_key: string | null, small_image: { url: string | null, label: string | null } | null }
              | { sku: string | null, name: string | null, url_key: string | null, small_image: { url: string | null, label: string | null } | null }
              | { sku: string | null, name: string | null, url_key: string | null, small_image: { url: string | null, label: string | null } | null }
            , prices: { price_including_tax: { value: number | null }, row_total_including_tax: { value: number | null } } | null }
          | { uid: string, quantity: number, not_available_message: string | null, links: Array<{ title: string | null } | null> | null, customizable_options: Array<{ label: string, values: Array<{ label: string, value: string } | null> } | null>, errors: Array<{ message: string } | null> | null, product:
              | { sku: string | null, name: string | null, url_key: string | null, small_image: { url: string | null, label: string | null } | null }
              | { sku: string | null, name: string | null, url_key: string | null, small_image: { url: string | null, label: string | null } | null }
              | { sku: string | null, name: string | null, url_key: string | null, small_image: { url: string | null, label: string | null } | null }
              | { sku: string | null, name: string | null, url_key: string | null, small_image: { url: string | null, label: string | null } | null }
              | { sku: string | null, name: string | null, url_key: string | null, small_image: { url: string | null, label: string | null } | null }
              | { sku: string | null, name: string | null, url_key: string | null, small_image: { url: string | null, label: string | null } | null }
            , prices: { price_including_tax: { value: number | null }, row_total_including_tax: { value: number | null } } | null }
          | { uid: string, quantity: number, not_available_message: string | null, customizable_options: Array<{ label: string, values: Array<{ label: string, value: string } | null> } | null>, errors: Array<{ message: string } | null> | null, product:
              | { sku: string | null, name: string | null, url_key: string | null, small_image: { url: string | null, label: string | null } | null }
              | { sku: string | null, name: string | null, url_key: string | null, small_image: { url: string | null, label: string | null } | null }
              | { sku: string | null, name: string | null, url_key: string | null, small_image: { url: string | null, label: string | null } | null }
              | { sku: string | null, name: string | null, url_key: string | null, small_image: { url: string | null, label: string | null } | null }
              | { sku: string | null, name: string | null, url_key: string | null, small_image: { url: string | null, label: string | null } | null }
              | { sku: string | null, name: string | null, url_key: string | null, small_image: { url: string | null, label: string | null } | null }
            , prices: { price_including_tax: { value: number | null }, row_total_including_tax: { value: number | null } } | null }
          | { uid: string, quantity: number, not_available_message: string | null, customizable_options: Array<{ label: string, values: Array<{ label: string, value: string } | null> } | null>, errors: Array<{ message: string } | null> | null, product:
              | { sku: string | null, name: string | null, url_key: string | null, small_image: { url: string | null, label: string | null } | null }
              | { sku: string | null, name: string | null, url_key: string | null, small_image: { url: string | null, label: string | null } | null }
              | { sku: string | null, name: string | null, url_key: string | null, small_image: { url: string | null, label: string | null } | null }
              | { sku: string | null, name: string | null, url_key: string | null, small_image: { url: string | null, label: string | null } | null }
              | { sku: string | null, name: string | null, url_key: string | null, small_image: { url: string | null, label: string | null } | null }
              | { sku: string | null, name: string | null, url_key: string | null, small_image: { url: string | null, label: string | null } | null }
            , prices: { price_including_tax: { value: number | null }, row_total_including_tax: { value: number | null } } | null }
         | null> } | null, prices: { subtotal_including_tax: { value: number | null } | null, discounts: Array<{ label: string, amount: { value: number | null } } | null> | null, grand_total: { value: number | null } | null } | null } | null } | null };

export type NavigationQueryVariables = Exact<{ [key: string]: never; }>;


export type NavigationQuery = { categories: { items: Array<{ uid: string, children: Array<{ uid: string, name: string | null, url_path: string | null, include_in_menu: number | null, position: number | null, children: Array<{ uid: string, name: string | null, url_path: string | null, include_in_menu: number | null, position: number | null, children: Array<{ uid: string, name: string | null, url_path: string | null, include_in_menu: number | null, position: number | null } | null> | null } | null> | null } | null> | null } | null> | null } | null };

type ProductTile_BundleProduct_Fragment = { uid: string, sku: string | null, name: string | null, url_key: string | null, listing_attributes: Array<{ code: string, label: string, value: string } | null>, small_image: { url: string | null, label: string | null } | null, price_range: { minimum_price: { regular_price: { value: number | null }, final_price: { value: number | null } }, maximum_price: { final_price: { value: number | null } } | null } };

type ProductTile_ConfigurableProduct_Fragment = { uid: string, sku: string | null, name: string | null, url_key: string | null, configurable_options: Array<{ attribute_code: string | null, label: string | null, position: number | null, values: Array<{ uid: string | null, label: string | null, swatch_data:
        | { __typename: 'ColorSwatchData', value: string | null }
        | { __typename: 'ImageSwatchData', thumbnail: string | null, value: string | null }
        | { __typename: 'TextSwatchData', value: string | null }
       | null } | null> | null } | null> | null, listing_attributes: Array<{ code: string, label: string, value: string } | null>, small_image: { url: string | null, label: string | null } | null, price_range: { minimum_price: { regular_price: { value: number | null }, final_price: { value: number | null } }, maximum_price: { final_price: { value: number | null } } | null } };

type ProductTile_DownloadableProduct_Fragment = { uid: string, sku: string | null, name: string | null, url_key: string | null, listing_attributes: Array<{ code: string, label: string, value: string } | null>, small_image: { url: string | null, label: string | null } | null, price_range: { minimum_price: { regular_price: { value: number | null }, final_price: { value: number | null } }, maximum_price: { final_price: { value: number | null } } | null } };

type ProductTile_GroupedProduct_Fragment = { uid: string, sku: string | null, name: string | null, url_key: string | null, listing_attributes: Array<{ code: string, label: string, value: string } | null>, small_image: { url: string | null, label: string | null } | null, price_range: { minimum_price: { regular_price: { value: number | null }, final_price: { value: number | null } }, maximum_price: { final_price: { value: number | null } } | null } };

type ProductTile_SimpleProduct_Fragment = { uid: string, sku: string | null, name: string | null, url_key: string | null, listing_attributes: Array<{ code: string, label: string, value: string } | null>, small_image: { url: string | null, label: string | null } | null, price_range: { minimum_price: { regular_price: { value: number | null }, final_price: { value: number | null } }, maximum_price: { final_price: { value: number | null } } | null } };

type ProductTile_VirtualProduct_Fragment = { uid: string, sku: string | null, name: string | null, url_key: string | null, listing_attributes: Array<{ code: string, label: string, value: string } | null>, small_image: { url: string | null, label: string | null } | null, price_range: { minimum_price: { regular_price: { value: number | null }, final_price: { value: number | null } }, maximum_price: { final_price: { value: number | null } } | null } };

export type ProductTileFragment =
  | ProductTile_BundleProduct_Fragment
  | ProductTile_ConfigurableProduct_Fragment
  | ProductTile_DownloadableProduct_Fragment
  | ProductTile_GroupedProduct_Fragment
  | ProductTile_SimpleProduct_Fragment
  | ProductTile_VirtualProduct_Fragment
;

export type ProductListingFragment = { total_count: number | null, page_info: { current_page: number | null, page_size: number | null, total_pages: number | null } | null, sort_fields: { default: string | null, options: Array<{ label: string | null, value: string | null } | null> | null } | null, aggregations: Array<{ attribute_code: string, label: string | null, options: Array<{ label: string | null, value: string, count: number | null, swatch_data:
        | { __typename: 'ColorSwatchData', value: string | null }
        | { __typename: 'ImageSwatchData', thumbnail: string | null, value: string | null }
        | { __typename: 'TextSwatchData', value: string | null }
       | null } | null> | null } | null> | null, items: Array<
    | { uid: string, sku: string | null, name: string | null, url_key: string | null, listing_attributes: Array<{ code: string, label: string, value: string } | null>, small_image: { url: string | null, label: string | null } | null, price_range: { minimum_price: { regular_price: { value: number | null }, final_price: { value: number | null } }, maximum_price: { final_price: { value: number | null } } | null } }
    | { uid: string, sku: string | null, name: string | null, url_key: string | null, configurable_options: Array<{ attribute_code: string | null, label: string | null, position: number | null, values: Array<{ uid: string | null, label: string | null, swatch_data:
            | { __typename: 'ColorSwatchData', value: string | null }
            | { __typename: 'ImageSwatchData', thumbnail: string | null, value: string | null }
            | { __typename: 'TextSwatchData', value: string | null }
           | null } | null> | null } | null> | null, listing_attributes: Array<{ code: string, label: string, value: string } | null>, small_image: { url: string | null, label: string | null } | null, price_range: { minimum_price: { regular_price: { value: number | null }, final_price: { value: number | null } }, maximum_price: { final_price: { value: number | null } } | null } }
    | { uid: string, sku: string | null, name: string | null, url_key: string | null, listing_attributes: Array<{ code: string, label: string, value: string } | null>, small_image: { url: string | null, label: string | null } | null, price_range: { minimum_price: { regular_price: { value: number | null }, final_price: { value: number | null } }, maximum_price: { final_price: { value: number | null } } | null } }
    | { uid: string, sku: string | null, name: string | null, url_key: string | null, listing_attributes: Array<{ code: string, label: string, value: string } | null>, small_image: { url: string | null, label: string | null } | null, price_range: { minimum_price: { regular_price: { value: number | null }, final_price: { value: number | null } }, maximum_price: { final_price: { value: number | null } } | null } }
    | { uid: string, sku: string | null, name: string | null, url_key: string | null, listing_attributes: Array<{ code: string, label: string, value: string } | null>, small_image: { url: string | null, label: string | null } | null, price_range: { minimum_price: { regular_price: { value: number | null }, final_price: { value: number | null } }, maximum_price: { final_price: { value: number | null } } | null } }
    | { uid: string, sku: string | null, name: string | null, url_key: string | null, listing_attributes: Array<{ code: string, label: string, value: string } | null>, small_image: { url: string | null, label: string | null } | null, price_range: { minimum_price: { regular_price: { value: number | null }, final_price: { value: number | null } }, maximum_price: { final_price: { value: number | null } } | null } }
   | null> | null };

export type CategoryListingQueryVariables = Exact<{
  uid: string;
  pageSize: number;
}>;


export type CategoryListingQuery = { categories: { items: Array<{ uid: string, name: string | null, url_path: string | null, description: string | null, meta_title: string | null, meta_description: string | null, display_mode: string | null, landing_page: number | null, breadcrumbs: Array<{ category_uid: string, category_name: string | null, category_url_path: string | null } | null> | null } | null> | null } | null, products: { total_count: number | null, page_info: { current_page: number | null, page_size: number | null, total_pages: number | null } | null, sort_fields: { default: string | null, options: Array<{ label: string | null, value: string | null } | null> | null } | null, aggregations: Array<{ attribute_code: string, label: string | null, options: Array<{ label: string | null, value: string, count: number | null, swatch_data:
          | { __typename: 'ColorSwatchData', value: string | null }
          | { __typename: 'ImageSwatchData', thumbnail: string | null, value: string | null }
          | { __typename: 'TextSwatchData', value: string | null }
         | null } | null> | null } | null> | null, items: Array<
      | { uid: string, sku: string | null, name: string | null, url_key: string | null, listing_attributes: Array<{ code: string, label: string, value: string } | null>, small_image: { url: string | null, label: string | null } | null, price_range: { minimum_price: { regular_price: { value: number | null }, final_price: { value: number | null } }, maximum_price: { final_price: { value: number | null } } | null } }
      | { uid: string, sku: string | null, name: string | null, url_key: string | null, configurable_options: Array<{ attribute_code: string | null, label: string | null, position: number | null, values: Array<{ uid: string | null, label: string | null, swatch_data:
              | { __typename: 'ColorSwatchData', value: string | null }
              | { __typename: 'ImageSwatchData', thumbnail: string | null, value: string | null }
              | { __typename: 'TextSwatchData', value: string | null }
             | null } | null> | null } | null> | null, listing_attributes: Array<{ code: string, label: string, value: string } | null>, small_image: { url: string | null, label: string | null } | null, price_range: { minimum_price: { regular_price: { value: number | null }, final_price: { value: number | null } }, maximum_price: { final_price: { value: number | null } } | null } }
      | { uid: string, sku: string | null, name: string | null, url_key: string | null, listing_attributes: Array<{ code: string, label: string, value: string } | null>, small_image: { url: string | null, label: string | null } | null, price_range: { minimum_price: { regular_price: { value: number | null }, final_price: { value: number | null } }, maximum_price: { final_price: { value: number | null } } | null } }
      | { uid: string, sku: string | null, name: string | null, url_key: string | null, listing_attributes: Array<{ code: string, label: string, value: string } | null>, small_image: { url: string | null, label: string | null } | null, price_range: { minimum_price: { regular_price: { value: number | null }, final_price: { value: number | null } }, maximum_price: { final_price: { value: number | null } } | null } }
      | { uid: string, sku: string | null, name: string | null, url_key: string | null, listing_attributes: Array<{ code: string, label: string, value: string } | null>, small_image: { url: string | null, label: string | null } | null, price_range: { minimum_price: { regular_price: { value: number | null }, final_price: { value: number | null } }, maximum_price: { final_price: { value: number | null } } | null } }
      | { uid: string, sku: string | null, name: string | null, url_key: string | null, listing_attributes: Array<{ code: string, label: string, value: string } | null>, small_image: { url: string | null, label: string | null } | null, price_range: { minimum_price: { regular_price: { value: number | null }, final_price: { value: number | null } }, maximum_price: { final_price: { value: number | null } } | null } }
     | null> | null } | null };

export type CategoryProductsQueryVariables = Exact<{
  filter: ProductAttributeFilterInput;
  sort: ProductAttributeSortInput;
  pageSize: number;
  currentPage: number;
}>;


export type CategoryProductsQuery = { products: { total_count: number | null, page_info: { current_page: number | null, page_size: number | null, total_pages: number | null } | null, sort_fields: { default: string | null, options: Array<{ label: string | null, value: string | null } | null> | null } | null, aggregations: Array<{ attribute_code: string, label: string | null, options: Array<{ label: string | null, value: string, count: number | null, swatch_data:
          | { __typename: 'ColorSwatchData', value: string | null }
          | { __typename: 'ImageSwatchData', thumbnail: string | null, value: string | null }
          | { __typename: 'TextSwatchData', value: string | null }
         | null } | null> | null } | null> | null, items: Array<
      | { uid: string, sku: string | null, name: string | null, url_key: string | null, listing_attributes: Array<{ code: string, label: string, value: string } | null>, small_image: { url: string | null, label: string | null } | null, price_range: { minimum_price: { regular_price: { value: number | null }, final_price: { value: number | null } }, maximum_price: { final_price: { value: number | null } } | null } }
      | { uid: string, sku: string | null, name: string | null, url_key: string | null, configurable_options: Array<{ attribute_code: string | null, label: string | null, position: number | null, values: Array<{ uid: string | null, label: string | null, swatch_data:
              | { __typename: 'ColorSwatchData', value: string | null }
              | { __typename: 'ImageSwatchData', thumbnail: string | null, value: string | null }
              | { __typename: 'TextSwatchData', value: string | null }
             | null } | null> | null } | null> | null, listing_attributes: Array<{ code: string, label: string, value: string } | null>, small_image: { url: string | null, label: string | null } | null, price_range: { minimum_price: { regular_price: { value: number | null }, final_price: { value: number | null } }, maximum_price: { final_price: { value: number | null } } | null } }
      | { uid: string, sku: string | null, name: string | null, url_key: string | null, listing_attributes: Array<{ code: string, label: string, value: string } | null>, small_image: { url: string | null, label: string | null } | null, price_range: { minimum_price: { regular_price: { value: number | null }, final_price: { value: number | null } }, maximum_price: { final_price: { value: number | null } } | null } }
      | { uid: string, sku: string | null, name: string | null, url_key: string | null, listing_attributes: Array<{ code: string, label: string, value: string } | null>, small_image: { url: string | null, label: string | null } | null, price_range: { minimum_price: { regular_price: { value: number | null }, final_price: { value: number | null } }, maximum_price: { final_price: { value: number | null } } | null } }
      | { uid: string, sku: string | null, name: string | null, url_key: string | null, listing_attributes: Array<{ code: string, label: string, value: string } | null>, small_image: { url: string | null, label: string | null } | null, price_range: { minimum_price: { regular_price: { value: number | null }, final_price: { value: number | null } }, maximum_price: { final_price: { value: number | null } } | null } }
      | { uid: string, sku: string | null, name: string | null, url_key: string | null, listing_attributes: Array<{ code: string, label: string, value: string } | null>, small_image: { url: string | null, label: string | null } | null, price_range: { minimum_price: { regular_price: { value: number | null }, final_price: { value: number | null } }, maximum_price: { final_price: { value: number | null } } | null } }
     | null> | null } | null };

export type ProductsBySkuQueryVariables = Exact<{
  skus: Array<string> | string;
  pageSize: number;
}>;


export type ProductsBySkuQuery = { products: { items: Array<
      | { uid: string, sku: string | null, name: string | null, url_key: string | null, listing_attributes: Array<{ code: string, label: string, value: string } | null>, small_image: { url: string | null, label: string | null } | null, price_range: { minimum_price: { regular_price: { value: number | null }, final_price: { value: number | null } }, maximum_price: { final_price: { value: number | null } } | null } }
      | { uid: string, sku: string | null, name: string | null, url_key: string | null, configurable_options: Array<{ attribute_code: string | null, label: string | null, position: number | null, values: Array<{ uid: string | null, label: string | null, swatch_data:
              | { __typename: 'ColorSwatchData', value: string | null }
              | { __typename: 'ImageSwatchData', thumbnail: string | null, value: string | null }
              | { __typename: 'TextSwatchData', value: string | null }
             | null } | null> | null } | null> | null, listing_attributes: Array<{ code: string, label: string, value: string } | null>, small_image: { url: string | null, label: string | null } | null, price_range: { minimum_price: { regular_price: { value: number | null }, final_price: { value: number | null } }, maximum_price: { final_price: { value: number | null } } | null } }
      | { uid: string, sku: string | null, name: string | null, url_key: string | null, listing_attributes: Array<{ code: string, label: string, value: string } | null>, small_image: { url: string | null, label: string | null } | null, price_range: { minimum_price: { regular_price: { value: number | null }, final_price: { value: number | null } }, maximum_price: { final_price: { value: number | null } } | null } }
      | { uid: string, sku: string | null, name: string | null, url_key: string | null, listing_attributes: Array<{ code: string, label: string, value: string } | null>, small_image: { url: string | null, label: string | null } | null, price_range: { minimum_price: { regular_price: { value: number | null }, final_price: { value: number | null } }, maximum_price: { final_price: { value: number | null } } | null } }
      | { uid: string, sku: string | null, name: string | null, url_key: string | null, listing_attributes: Array<{ code: string, label: string, value: string } | null>, small_image: { url: string | null, label: string | null } | null, price_range: { minimum_price: { regular_price: { value: number | null }, final_price: { value: number | null } }, maximum_price: { final_price: { value: number | null } } | null } }
      | { uid: string, sku: string | null, name: string | null, url_key: string | null, listing_attributes: Array<{ code: string, label: string, value: string } | null>, small_image: { url: string | null, label: string | null } | null, price_range: { minimum_price: { regular_price: { value: number | null }, final_price: { value: number | null } }, maximum_price: { final_price: { value: number | null } } | null } }
     | null> | null } | null };

export type CategoryBlockProductsQueryVariables = Exact<{
  uid: string;
  sort: ProductAttributeSortInput;
  pageSize: number;
}>;


export type CategoryBlockProductsQuery = { products: { items: Array<
      | { uid: string, sku: string | null, name: string | null, url_key: string | null, listing_attributes: Array<{ code: string, label: string, value: string } | null>, small_image: { url: string | null, label: string | null } | null, price_range: { minimum_price: { regular_price: { value: number | null }, final_price: { value: number | null } }, maximum_price: { final_price: { value: number | null } } | null } }
      | { uid: string, sku: string | null, name: string | null, url_key: string | null, configurable_options: Array<{ attribute_code: string | null, label: string | null, position: number | null, values: Array<{ uid: string | null, label: string | null, swatch_data:
              | { __typename: 'ColorSwatchData', value: string | null }
              | { __typename: 'ImageSwatchData', thumbnail: string | null, value: string | null }
              | { __typename: 'TextSwatchData', value: string | null }
             | null } | null> | null } | null> | null, listing_attributes: Array<{ code: string, label: string, value: string } | null>, small_image: { url: string | null, label: string | null } | null, price_range: { minimum_price: { regular_price: { value: number | null }, final_price: { value: number | null } }, maximum_price: { final_price: { value: number | null } } | null } }
      | { uid: string, sku: string | null, name: string | null, url_key: string | null, listing_attributes: Array<{ code: string, label: string, value: string } | null>, small_image: { url: string | null, label: string | null } | null, price_range: { minimum_price: { regular_price: { value: number | null }, final_price: { value: number | null } }, maximum_price: { final_price: { value: number | null } } | null } }
      | { uid: string, sku: string | null, name: string | null, url_key: string | null, listing_attributes: Array<{ code: string, label: string, value: string } | null>, small_image: { url: string | null, label: string | null } | null, price_range: { minimum_price: { regular_price: { value: number | null }, final_price: { value: number | null } }, maximum_price: { final_price: { value: number | null } } | null } }
      | { uid: string, sku: string | null, name: string | null, url_key: string | null, listing_attributes: Array<{ code: string, label: string, value: string } | null>, small_image: { url: string | null, label: string | null } | null, price_range: { minimum_price: { regular_price: { value: number | null }, final_price: { value: number | null } }, maximum_price: { final_price: { value: number | null } } | null } }
      | { uid: string, sku: string | null, name: string | null, url_key: string | null, listing_attributes: Array<{ code: string, label: string, value: string } | null>, small_image: { url: string | null, label: string | null } | null, price_range: { minimum_price: { regular_price: { value: number | null }, final_price: { value: number | null } }, maximum_price: { final_price: { value: number | null } } | null } }
     | null> | null } | null };

export type CategoriesByUidQueryVariables = Exact<{
  uids: Array<string> | string;
}>;


export type CategoriesByUidQuery = { categories: { items: Array<{ uid: string, name: string | null, url_path: string | null, image: string | null } | null> | null } | null };

export type ProductQueryVariables = Exact<{
  urlKey: string;
}>;


export type ProductQuery = { products: { items: Array<
      | { __typename: 'BundleProduct', uid: string, sku: string | null, name: string | null, url_key: string | null, meta_title: string | null, meta_description: string | null, stock_status: ProductStockStatus | null, items: Array<{ uid: string | null, title: string | null, required: boolean | null, type: string | null, position: number | null, options: Array<{ uid: string, label: string | null, quantity: number | null, can_change_quantity: boolean | null, is_default: boolean | null, position: number | null, product:
              | { sku: string | null }
              | { sku: string | null }
              | { sku: string | null }
              | { sku: string | null }
              | { sku: string | null }
              | { sku: string | null }
             | null } | null> | null } | null> | null, options: Array<
          | { __typename: 'CustomizableAreaOption', uid: string, title: string | null, required: boolean | null, sort_order: number | null, value: { uid: string, max_characters: number | null } | null }
          | { __typename: 'CustomizableCheckboxOption', uid: string, title: string | null, required: boolean | null, sort_order: number | null, choices: Array<{ uid: string, title: string | null, sort_order: number | null } | null> | null }
          | { __typename: 'CustomizableDateOption', uid: string, title: string | null, required: boolean | null, sort_order: number | null, value: { uid: string, type: CustomizableDateTypeEnum | null } | null }
          | { __typename: 'CustomizableDropDownOption', uid: string, title: string | null, required: boolean | null, sort_order: number | null, choices: Array<{ uid: string, title: string | null, sort_order: number | null } | null> | null }
          | { __typename: 'CustomizableFieldOption', uid: string, title: string | null, required: boolean | null, sort_order: number | null, value: { uid: string, max_characters: number | null } | null }
          | { __typename: 'CustomizableFileOption', uid: string, title: string | null, required: boolean | null, sort_order: number | null }
          | { __typename: 'CustomizableMultipleOption', uid: string, title: string | null, required: boolean | null, sort_order: number | null, choices: Array<{ uid: string, title: string | null, sort_order: number | null } | null> | null }
          | { __typename: 'CustomizableRadioOption', uid: string, title: string | null, required: boolean | null, sort_order: number | null, choices: Array<{ uid: string, title: string | null, sort_order: number | null } | null> | null }
         | null> | null, image: { url: string | null, label: string | null } | null, media_gallery: Array<
          | { __typename: 'ProductImage', url: string | null, label: string | null, position: number | null, disabled: boolean | null }
          | { __typename: 'ProductVideo', url: string | null, label: string | null, position: number | null, disabled: boolean | null }
         | null> | null, description: { html: string } | null, short_description: { html: string } | null, content_block: { block_id: number | null, identifier: string | null, blocks_json: string | null, blocks_version: number | null } | null, categories: Array<{ uid: string, name: string | null, url_path: string | null, level: number | null, breadcrumbs: Array<{ category_uid: string, category_name: string | null, category_url_path: string | null } | null> | null } | null> | null, custom_attributesV2: { items: Array<
            | { code: string, selected_options: Array<{ label: string } | null> }
            | { value: string, code: string }
           | null> } | null }
      | { __typename: 'ConfigurableProduct', uid: string, sku: string | null, name: string | null, url_key: string | null, meta_title: string | null, meta_description: string | null, stock_status: ProductStockStatus | null, configurable_options: Array<{ attribute_code: string | null, label: string | null, position: number | null, values: Array<{ uid: string | null, label: string | null, swatch_data:
              | { __typename: 'ColorSwatchData', value: string | null }
              | { __typename: 'ImageSwatchData', thumbnail: string | null, value: string | null }
              | { __typename: 'TextSwatchData', value: string | null }
             | null } | null> | null } | null> | null, variants: Array<{ attributes: Array<{ code: string | null, uid: string, value_index: number | null } | null> | null, product: { uid: string, sku: string | null, image: { url: string | null, label: string | null } | null } | null } | null> | null, options: Array<
          | { __typename: 'CustomizableAreaOption', uid: string, title: string | null, required: boolean | null, sort_order: number | null, value: { uid: string, max_characters: number | null } | null }
          | { __typename: 'CustomizableCheckboxOption', uid: string, title: string | null, required: boolean | null, sort_order: number | null, choices: Array<{ uid: string, title: string | null, sort_order: number | null } | null> | null }
          | { __typename: 'CustomizableDateOption', uid: string, title: string | null, required: boolean | null, sort_order: number | null, value: { uid: string, type: CustomizableDateTypeEnum | null } | null }
          | { __typename: 'CustomizableDropDownOption', uid: string, title: string | null, required: boolean | null, sort_order: number | null, choices: Array<{ uid: string, title: string | null, sort_order: number | null } | null> | null }
          | { __typename: 'CustomizableFieldOption', uid: string, title: string | null, required: boolean | null, sort_order: number | null, value: { uid: string, max_characters: number | null } | null }
          | { __typename: 'CustomizableFileOption', uid: string, title: string | null, required: boolean | null, sort_order: number | null }
          | { __typename: 'CustomizableMultipleOption', uid: string, title: string | null, required: boolean | null, sort_order: number | null, choices: Array<{ uid: string, title: string | null, sort_order: number | null } | null> | null }
          | { __typename: 'CustomizableRadioOption', uid: string, title: string | null, required: boolean | null, sort_order: number | null, choices: Array<{ uid: string, title: string | null, sort_order: number | null } | null> | null }
         | null> | null, image: { url: string | null, label: string | null } | null, media_gallery: Array<
          | { __typename: 'ProductImage', url: string | null, label: string | null, position: number | null, disabled: boolean | null }
          | { __typename: 'ProductVideo', url: string | null, label: string | null, position: number | null, disabled: boolean | null }
         | null> | null, description: { html: string } | null, short_description: { html: string } | null, content_block: { block_id: number | null, identifier: string | null, blocks_json: string | null, blocks_version: number | null } | null, categories: Array<{ uid: string, name: string | null, url_path: string | null, level: number | null, breadcrumbs: Array<{ category_uid: string, category_name: string | null, category_url_path: string | null } | null> | null } | null> | null, custom_attributesV2: { items: Array<
            | { code: string, selected_options: Array<{ label: string } | null> }
            | { value: string, code: string }
           | null> } | null }
      | { __typename: 'DownloadableProduct', links_title: string | null, links_purchased_separately: number | null, uid: string, sku: string | null, name: string | null, url_key: string | null, meta_title: string | null, meta_description: string | null, stock_status: ProductStockStatus | null, options: Array<
          | { __typename: 'CustomizableAreaOption', uid: string, title: string | null, required: boolean | null, sort_order: number | null, value: { uid: string, max_characters: number | null } | null }
          | { __typename: 'CustomizableCheckboxOption', uid: string, title: string | null, required: boolean | null, sort_order: number | null, choices: Array<{ uid: string, title: string | null, sort_order: number | null } | null> | null }
          | { __typename: 'CustomizableDateOption', uid: string, title: string | null, required: boolean | null, sort_order: number | null, value: { uid: string, type: CustomizableDateTypeEnum | null } | null }
          | { __typename: 'CustomizableDropDownOption', uid: string, title: string | null, required: boolean | null, sort_order: number | null, choices: Array<{ uid: string, title: string | null, sort_order: number | null } | null> | null }
          | { __typename: 'CustomizableFieldOption', uid: string, title: string | null, required: boolean | null, sort_order: number | null, value: { uid: string, max_characters: number | null } | null }
          | { __typename: 'CustomizableFileOption', uid: string, title: string | null, required: boolean | null, sort_order: number | null }
          | { __typename: 'CustomizableMultipleOption', uid: string, title: string | null, required: boolean | null, sort_order: number | null, choices: Array<{ uid: string, title: string | null, sort_order: number | null } | null> | null }
          | { __typename: 'CustomizableRadioOption', uid: string, title: string | null, required: boolean | null, sort_order: number | null, choices: Array<{ uid: string, title: string | null, sort_order: number | null } | null> | null }
         | null> | null, downloadable_product_links: Array<{ uid: string, title: string | null, sort_order: number | null } | null> | null, downloadable_product_samples: Array<{ title: string | null, sort_order: number | null, sample_url: string | null } | null> | null, image: { url: string | null, label: string | null } | null, media_gallery: Array<
          | { __typename: 'ProductImage', url: string | null, label: string | null, position: number | null, disabled: boolean | null }
          | { __typename: 'ProductVideo', url: string | null, label: string | null, position: number | null, disabled: boolean | null }
         | null> | null, description: { html: string } | null, short_description: { html: string } | null, content_block: { block_id: number | null, identifier: string | null, blocks_json: string | null, blocks_version: number | null } | null, categories: Array<{ uid: string, name: string | null, url_path: string | null, level: number | null, breadcrumbs: Array<{ category_uid: string, category_name: string | null, category_url_path: string | null } | null> | null } | null> | null, custom_attributesV2: { items: Array<
            | { code: string, selected_options: Array<{ label: string } | null> }
            | { value: string, code: string }
           | null> } | null }
      | { __typename: 'GroupedProduct', uid: string, sku: string | null, name: string | null, url_key: string | null, meta_title: string | null, meta_description: string | null, stock_status: ProductStockStatus | null, items: Array<{ position: number | null, qty: number | null, product:
            | { uid: string, sku: string | null, name: string | null, thumbnail: { url: string | null, label: string | null } | null }
            | { uid: string, sku: string | null, name: string | null, thumbnail: { url: string | null, label: string | null } | null }
            | { uid: string, sku: string | null, name: string | null, thumbnail: { url: string | null, label: string | null } | null }
            | { uid: string, sku: string | null, name: string | null, thumbnail: { url: string | null, label: string | null } | null }
            | { uid: string, sku: string | null, name: string | null, thumbnail: { url: string | null, label: string | null } | null }
            | { uid: string, sku: string | null, name: string | null, thumbnail: { url: string | null, label: string | null } | null }
           | null } | null> | null, image: { url: string | null, label: string | null } | null, media_gallery: Array<
          | { __typename: 'ProductImage', url: string | null, label: string | null, position: number | null, disabled: boolean | null }
          | { __typename: 'ProductVideo', url: string | null, label: string | null, position: number | null, disabled: boolean | null }
         | null> | null, description: { html: string } | null, short_description: { html: string } | null, content_block: { block_id: number | null, identifier: string | null, blocks_json: string | null, blocks_version: number | null } | null, categories: Array<{ uid: string, name: string | null, url_path: string | null, level: number | null, breadcrumbs: Array<{ category_uid: string, category_name: string | null, category_url_path: string | null } | null> | null } | null> | null, custom_attributesV2: { items: Array<
            | { code: string, selected_options: Array<{ label: string } | null> }
            | { value: string, code: string }
           | null> } | null }
      | { __typename: 'SimpleProduct', uid: string, sku: string | null, name: string | null, url_key: string | null, meta_title: string | null, meta_description: string | null, stock_status: ProductStockStatus | null, options: Array<
          | { __typename: 'CustomizableAreaOption', uid: string, title: string | null, required: boolean | null, sort_order: number | null, value: { uid: string, max_characters: number | null } | null }
          | { __typename: 'CustomizableCheckboxOption', uid: string, title: string | null, required: boolean | null, sort_order: number | null, choices: Array<{ uid: string, title: string | null, sort_order: number | null } | null> | null }
          | { __typename: 'CustomizableDateOption', uid: string, title: string | null, required: boolean | null, sort_order: number | null, value: { uid: string, type: CustomizableDateTypeEnum | null } | null }
          | { __typename: 'CustomizableDropDownOption', uid: string, title: string | null, required: boolean | null, sort_order: number | null, choices: Array<{ uid: string, title: string | null, sort_order: number | null } | null> | null }
          | { __typename: 'CustomizableFieldOption', uid: string, title: string | null, required: boolean | null, sort_order: number | null, value: { uid: string, max_characters: number | null } | null }
          | { __typename: 'CustomizableFileOption', uid: string, title: string | null, required: boolean | null, sort_order: number | null }
          | { __typename: 'CustomizableMultipleOption', uid: string, title: string | null, required: boolean | null, sort_order: number | null, choices: Array<{ uid: string, title: string | null, sort_order: number | null } | null> | null }
          | { __typename: 'CustomizableRadioOption', uid: string, title: string | null, required: boolean | null, sort_order: number | null, choices: Array<{ uid: string, title: string | null, sort_order: number | null } | null> | null }
         | null> | null, image: { url: string | null, label: string | null } | null, media_gallery: Array<
          | { __typename: 'ProductImage', url: string | null, label: string | null, position: number | null, disabled: boolean | null }
          | { __typename: 'ProductVideo', url: string | null, label: string | null, position: number | null, disabled: boolean | null }
         | null> | null, description: { html: string } | null, short_description: { html: string } | null, content_block: { block_id: number | null, identifier: string | null, blocks_json: string | null, blocks_version: number | null } | null, categories: Array<{ uid: string, name: string | null, url_path: string | null, level: number | null, breadcrumbs: Array<{ category_uid: string, category_name: string | null, category_url_path: string | null } | null> | null } | null> | null, custom_attributesV2: { items: Array<
            | { code: string, selected_options: Array<{ label: string } | null> }
            | { value: string, code: string }
           | null> } | null }
      | { __typename: 'VirtualProduct', uid: string, sku: string | null, name: string | null, url_key: string | null, meta_title: string | null, meta_description: string | null, stock_status: ProductStockStatus | null, options: Array<
          | { __typename: 'CustomizableAreaOption', uid: string, title: string | null, required: boolean | null, sort_order: number | null, value: { uid: string, max_characters: number | null } | null }
          | { __typename: 'CustomizableCheckboxOption', uid: string, title: string | null, required: boolean | null, sort_order: number | null, choices: Array<{ uid: string, title: string | null, sort_order: number | null } | null> | null }
          | { __typename: 'CustomizableDateOption', uid: string, title: string | null, required: boolean | null, sort_order: number | null, value: { uid: string, type: CustomizableDateTypeEnum | null } | null }
          | { __typename: 'CustomizableDropDownOption', uid: string, title: string | null, required: boolean | null, sort_order: number | null, choices: Array<{ uid: string, title: string | null, sort_order: number | null } | null> | null }
          | { __typename: 'CustomizableFieldOption', uid: string, title: string | null, required: boolean | null, sort_order: number | null, value: { uid: string, max_characters: number | null } | null }
          | { __typename: 'CustomizableFileOption', uid: string, title: string | null, required: boolean | null, sort_order: number | null }
          | { __typename: 'CustomizableMultipleOption', uid: string, title: string | null, required: boolean | null, sort_order: number | null, choices: Array<{ uid: string, title: string | null, sort_order: number | null } | null> | null }
          | { __typename: 'CustomizableRadioOption', uid: string, title: string | null, required: boolean | null, sort_order: number | null, choices: Array<{ uid: string, title: string | null, sort_order: number | null } | null> | null }
         | null> | null, image: { url: string | null, label: string | null } | null, media_gallery: Array<
          | { __typename: 'ProductImage', url: string | null, label: string | null, position: number | null, disabled: boolean | null }
          | { __typename: 'ProductVideo', url: string | null, label: string | null, position: number | null, disabled: boolean | null }
         | null> | null, description: { html: string } | null, short_description: { html: string } | null, content_block: { block_id: number | null, identifier: string | null, blocks_json: string | null, blocks_version: number | null } | null, categories: Array<{ uid: string, name: string | null, url_path: string | null, level: number | null, breadcrumbs: Array<{ category_uid: string, category_name: string | null, category_url_path: string | null } | null> | null } | null> | null, custom_attributesV2: { items: Array<
            | { code: string, selected_options: Array<{ label: string } | null> }
            | { value: string, code: string }
           | null> } | null }
     | null> | null } | null };

export type ProductAttributeMetadataQueryVariables = Exact<{ [key: string]: never; }>;


export type ProductAttributeMetadataQuery = { attributesList: { items: Array<
      | { code: string, label: string | null, frontend_input: AttributeFrontendInputEnum | null }
      | { code: string, label: string | null, frontend_input: AttributeFrontendInputEnum | null }
      | { code: string, label: string | null, frontend_input: AttributeFrontendInputEnum | null }
     | null> } | null };

export type BrandsQueryVariables = Exact<{
  attributes?: Array<AttributeInput> | AttributeInput | null | undefined;
}>;


export type BrandsQuery = { customAttributeMetadataV2: { items: Array<
      | { code: string, options: Array<{ label: string, value: string } | null> }
      | { code: string, options: Array<{ label: string, value: string } | null> }
      | { code: string, options: Array<{ label: string, value: string } | null> }
     | null> } };

export type ProductPricesQueryVariables = Exact<{
  sku: string;
}>;


export type ProductPricesQuery = { products: { items: Array<
      | { __typename: 'BundleProduct', dynamic_price: boolean | null, uid: string, sku: string | null, items: Array<{ options: Array<{ uid: string, price: number | null, price_type: PriceTypeEnum | null } | null> | null } | null> | null, options: Array<
          | { value: { uid: string, price: number | null, price_type: PriceTypeEnum | null } | null }
          | { choices: Array<{ uid: string, price: number | null, price_type: PriceTypeEnum | null } | null> | null }
          | { value: { uid: string, price: number | null, price_type: PriceTypeEnum | null } | null }
          | { choices: Array<{ uid: string, price: number | null, price_type: PriceTypeEnum | null } | null> | null }
          | { value: { uid: string, price: number | null, price_type: PriceTypeEnum | null } | null }
          | { choices: Array<{ uid: string, price: number | null, price_type: PriceTypeEnum | null } | null> | null }
          | { choices: Array<{ uid: string, price: number | null, price_type: PriceTypeEnum | null } | null> | null }
          | Record<PropertyKey, never>
         | null> | null, price_range: { minimum_price: { regular_price: { value: number | null }, final_price: { value: number | null } }, maximum_price: { final_price: { value: number | null } } | null }, price_tiers: Array<{ quantity: number | null, final_price: { value: number | null } | null, discount: { percent_off: number | null } | null } | null> | null }
      | { __typename: 'ConfigurableProduct', uid: string, sku: string | null, variants: Array<{ product: { sku: string | null, price_range: { minimum_price: { regular_price: { value: number | null }, final_price: { value: number | null } } }, price_tiers: Array<{ quantity: number | null, final_price: { value: number | null } | null, discount: { percent_off: number | null } | null } | null> | null } | null } | null> | null, options: Array<
          | { value: { uid: string, price: number | null, price_type: PriceTypeEnum | null } | null }
          | { choices: Array<{ uid: string, price: number | null, price_type: PriceTypeEnum | null } | null> | null }
          | { value: { uid: string, price: number | null, price_type: PriceTypeEnum | null } | null }
          | { choices: Array<{ uid: string, price: number | null, price_type: PriceTypeEnum | null } | null> | null }
          | { value: { uid: string, price: number | null, price_type: PriceTypeEnum | null } | null }
          | { choices: Array<{ uid: string, price: number | null, price_type: PriceTypeEnum | null } | null> | null }
          | { choices: Array<{ uid: string, price: number | null, price_type: PriceTypeEnum | null } | null> | null }
          | Record<PropertyKey, never>
         | null> | null, price_range: { minimum_price: { regular_price: { value: number | null }, final_price: { value: number | null } }, maximum_price: { final_price: { value: number | null } } | null }, price_tiers: Array<{ quantity: number | null, final_price: { value: number | null } | null, discount: { percent_off: number | null } | null } | null> | null }
      | { __typename: 'DownloadableProduct', uid: string, sku: string | null, downloadable_product_links: Array<{ uid: string, price: number | null } | null> | null, options: Array<
          | { value: { uid: string, price: number | null, price_type: PriceTypeEnum | null } | null }
          | { choices: Array<{ uid: string, price: number | null, price_type: PriceTypeEnum | null } | null> | null }
          | { value: { uid: string, price: number | null, price_type: PriceTypeEnum | null } | null }
          | { choices: Array<{ uid: string, price: number | null, price_type: PriceTypeEnum | null } | null> | null }
          | { value: { uid: string, price: number | null, price_type: PriceTypeEnum | null } | null }
          | { choices: Array<{ uid: string, price: number | null, price_type: PriceTypeEnum | null } | null> | null }
          | { choices: Array<{ uid: string, price: number | null, price_type: PriceTypeEnum | null } | null> | null }
          | Record<PropertyKey, never>
         | null> | null, price_range: { minimum_price: { regular_price: { value: number | null }, final_price: { value: number | null } }, maximum_price: { final_price: { value: number | null } } | null }, price_tiers: Array<{ quantity: number | null, final_price: { value: number | null } | null, discount: { percent_off: number | null } | null } | null> | null }
      | { __typename: 'GroupedProduct', uid: string, sku: string | null, items: Array<{ product:
            | { uid: string, sku: string | null, price_range: { minimum_price: { regular_price: { value: number | null }, final_price: { value: number | null } } }, price_tiers: Array<{ quantity: number | null, final_price: { value: number | null } | null, discount: { percent_off: number | null } | null } | null> | null }
            | { uid: string, sku: string | null, price_range: { minimum_price: { regular_price: { value: number | null }, final_price: { value: number | null } } }, price_tiers: Array<{ quantity: number | null, final_price: { value: number | null } | null, discount: { percent_off: number | null } | null } | null> | null }
            | { uid: string, sku: string | null, price_range: { minimum_price: { regular_price: { value: number | null }, final_price: { value: number | null } } }, price_tiers: Array<{ quantity: number | null, final_price: { value: number | null } | null, discount: { percent_off: number | null } | null } | null> | null }
            | { uid: string, sku: string | null, price_range: { minimum_price: { regular_price: { value: number | null }, final_price: { value: number | null } } }, price_tiers: Array<{ quantity: number | null, final_price: { value: number | null } | null, discount: { percent_off: number | null } | null } | null> | null }
            | { uid: string, sku: string | null, price_range: { minimum_price: { regular_price: { value: number | null }, final_price: { value: number | null } } }, price_tiers: Array<{ quantity: number | null, final_price: { value: number | null } | null, discount: { percent_off: number | null } | null } | null> | null }
            | { uid: string, sku: string | null, price_range: { minimum_price: { regular_price: { value: number | null }, final_price: { value: number | null } } }, price_tiers: Array<{ quantity: number | null, final_price: { value: number | null } | null, discount: { percent_off: number | null } | null } | null> | null }
           | null } | null> | null, price_range: { minimum_price: { regular_price: { value: number | null }, final_price: { value: number | null } }, maximum_price: { final_price: { value: number | null } } | null }, price_tiers: Array<{ quantity: number | null, final_price: { value: number | null } | null, discount: { percent_off: number | null } | null } | null> | null }
      | { __typename: 'SimpleProduct', uid: string, sku: string | null, options: Array<
          | { value: { uid: string, price: number | null, price_type: PriceTypeEnum | null } | null }
          | { choices: Array<{ uid: string, price: number | null, price_type: PriceTypeEnum | null } | null> | null }
          | { value: { uid: string, price: number | null, price_type: PriceTypeEnum | null } | null }
          | { choices: Array<{ uid: string, price: number | null, price_type: PriceTypeEnum | null } | null> | null }
          | { value: { uid: string, price: number | null, price_type: PriceTypeEnum | null } | null }
          | { choices: Array<{ uid: string, price: number | null, price_type: PriceTypeEnum | null } | null> | null }
          | { choices: Array<{ uid: string, price: number | null, price_type: PriceTypeEnum | null } | null> | null }
          | Record<PropertyKey, never>
         | null> | null, price_range: { minimum_price: { regular_price: { value: number | null }, final_price: { value: number | null } }, maximum_price: { final_price: { value: number | null } } | null }, price_tiers: Array<{ quantity: number | null, final_price: { value: number | null } | null, discount: { percent_off: number | null } | null } | null> | null }
      | { __typename: 'VirtualProduct', uid: string, sku: string | null, options: Array<
          | { value: { uid: string, price: number | null, price_type: PriceTypeEnum | null } | null }
          | { choices: Array<{ uid: string, price: number | null, price_type: PriceTypeEnum | null } | null> | null }
          | { value: { uid: string, price: number | null, price_type: PriceTypeEnum | null } | null }
          | { choices: Array<{ uid: string, price: number | null, price_type: PriceTypeEnum | null } | null> | null }
          | { value: { uid: string, price: number | null, price_type: PriceTypeEnum | null } | null }
          | { choices: Array<{ uid: string, price: number | null, price_type: PriceTypeEnum | null } | null> | null }
          | { choices: Array<{ uid: string, price: number | null, price_type: PriceTypeEnum | null } | null> | null }
          | Record<PropertyKey, never>
         | null> | null, price_range: { minimum_price: { regular_price: { value: number | null }, final_price: { value: number | null } }, maximum_price: { final_price: { value: number | null } } | null }, price_tiers: Array<{ quantity: number | null, final_price: { value: number | null } | null, discount: { percent_off: number | null } | null } | null> | null }
     | null> | null } | null };

export type ProductStockQueryVariables = Exact<{
  sku: string;
}>;


export type ProductStockQuery = { products: { items: Array<
      | { __typename: 'BundleProduct', uid: string, sku: string | null, stock_status: ProductStockStatus | null, only_x_left_in_stock: number | null, items: Array<{ options: Array<{ product:
              | { uid: string, sku: string | null, stock_status: ProductStockStatus | null, only_x_left_in_stock: number | null }
              | { uid: string, sku: string | null, stock_status: ProductStockStatus | null, only_x_left_in_stock: number | null }
              | { uid: string, sku: string | null, stock_status: ProductStockStatus | null, only_x_left_in_stock: number | null }
              | { uid: string, sku: string | null, stock_status: ProductStockStatus | null, only_x_left_in_stock: number | null }
              | { uid: string, sku: string | null, stock_status: ProductStockStatus | null, only_x_left_in_stock: number | null }
              | { uid: string, sku: string | null, stock_status: ProductStockStatus | null, only_x_left_in_stock: number | null }
             | null } | null> | null } | null> | null }
      | { __typename: 'ConfigurableProduct', uid: string, sku: string | null, stock_status: ProductStockStatus | null, only_x_left_in_stock: number | null, variants: Array<{ product: { uid: string, sku: string | null, stock_status: ProductStockStatus | null, only_x_left_in_stock: number | null } | null } | null> | null }
      | { __typename: 'DownloadableProduct', uid: string, sku: string | null, stock_status: ProductStockStatus | null, only_x_left_in_stock: number | null }
      | { __typename: 'GroupedProduct', uid: string, sku: string | null, stock_status: ProductStockStatus | null, only_x_left_in_stock: number | null, items: Array<{ product:
            | { uid: string, sku: string | null, stock_status: ProductStockStatus | null, only_x_left_in_stock: number | null }
            | { uid: string, sku: string | null, stock_status: ProductStockStatus | null, only_x_left_in_stock: number | null }
            | { uid: string, sku: string | null, stock_status: ProductStockStatus | null, only_x_left_in_stock: number | null }
            | { uid: string, sku: string | null, stock_status: ProductStockStatus | null, only_x_left_in_stock: number | null }
            | { uid: string, sku: string | null, stock_status: ProductStockStatus | null, only_x_left_in_stock: number | null }
            | { uid: string, sku: string | null, stock_status: ProductStockStatus | null, only_x_left_in_stock: number | null }
           | null } | null> | null }
      | { __typename: 'SimpleProduct', uid: string, sku: string | null, stock_status: ProductStockStatus | null, only_x_left_in_stock: number | null }
      | { __typename: 'VirtualProduct', uid: string, sku: string | null, stock_status: ProductStockStatus | null, only_x_left_in_stock: number | null }
     | null> | null } | null };

export type ProductRailsQueryVariables = Exact<{
  sku: string;
}>;


export type ProductRailsQuery = { products: { items: Array<
      | { uid: string, sku: string | null, related_products: Array<
          | { uid: string, sku: string | null, name: string | null, url_key: string | null, listing_attributes: Array<{ code: string, label: string, value: string } | null>, small_image: { url: string | null, label: string | null } | null, price_range: { minimum_price: { regular_price: { value: number | null }, final_price: { value: number | null } }, maximum_price: { final_price: { value: number | null } } | null } }
          | { uid: string, sku: string | null, name: string | null, url_key: string | null, configurable_options: Array<{ attribute_code: string | null, label: string | null, position: number | null, values: Array<{ uid: string | null, label: string | null, swatch_data:
                  | { __typename: 'ColorSwatchData', value: string | null }
                  | { __typename: 'ImageSwatchData', thumbnail: string | null, value: string | null }
                  | { __typename: 'TextSwatchData', value: string | null }
                 | null } | null> | null } | null> | null, listing_attributes: Array<{ code: string, label: string, value: string } | null>, small_image: { url: string | null, label: string | null } | null, price_range: { minimum_price: { regular_price: { value: number | null }, final_price: { value: number | null } }, maximum_price: { final_price: { value: number | null } } | null } }
          | { uid: string, sku: string | null, name: string | null, url_key: string | null, listing_attributes: Array<{ code: string, label: string, value: string } | null>, small_image: { url: string | null, label: string | null } | null, price_range: { minimum_price: { regular_price: { value: number | null }, final_price: { value: number | null } }, maximum_price: { final_price: { value: number | null } } | null } }
          | { uid: string, sku: string | null, name: string | null, url_key: string | null, listing_attributes: Array<{ code: string, label: string, value: string } | null>, small_image: { url: string | null, label: string | null } | null, price_range: { minimum_price: { regular_price: { value: number | null }, final_price: { value: number | null } }, maximum_price: { final_price: { value: number | null } } | null } }
          | { uid: string, sku: string | null, name: string | null, url_key: string | null, listing_attributes: Array<{ code: string, label: string, value: string } | null>, small_image: { url: string | null, label: string | null } | null, price_range: { minimum_price: { regular_price: { value: number | null }, final_price: { value: number | null } }, maximum_price: { final_price: { value: number | null } } | null } }
          | { uid: string, sku: string | null, name: string | null, url_key: string | null, listing_attributes: Array<{ code: string, label: string, value: string } | null>, small_image: { url: string | null, label: string | null } | null, price_range: { minimum_price: { regular_price: { value: number | null }, final_price: { value: number | null } }, maximum_price: { final_price: { value: number | null } } | null } }
         | null> | null, upsell_products: Array<
          | { uid: string, sku: string | null, name: string | null, url_key: string | null, listing_attributes: Array<{ code: string, label: string, value: string } | null>, small_image: { url: string | null, label: string | null } | null, price_range: { minimum_price: { regular_price: { value: number | null }, final_price: { value: number | null } }, maximum_price: { final_price: { value: number | null } } | null } }
          | { uid: string, sku: string | null, name: string | null, url_key: string | null, configurable_options: Array<{ attribute_code: string | null, label: string | null, position: number | null, values: Array<{ uid: string | null, label: string | null, swatch_data:
                  | { __typename: 'ColorSwatchData', value: string | null }
                  | { __typename: 'ImageSwatchData', thumbnail: string | null, value: string | null }
                  | { __typename: 'TextSwatchData', value: string | null }
                 | null } | null> | null } | null> | null, listing_attributes: Array<{ code: string, label: string, value: string } | null>, small_image: { url: string | null, label: string | null } | null, price_range: { minimum_price: { regular_price: { value: number | null }, final_price: { value: number | null } }, maximum_price: { final_price: { value: number | null } } | null } }
          | { uid: string, sku: string | null, name: string | null, url_key: string | null, listing_attributes: Array<{ code: string, label: string, value: string } | null>, small_image: { url: string | null, label: string | null } | null, price_range: { minimum_price: { regular_price: { value: number | null }, final_price: { value: number | null } }, maximum_price: { final_price: { value: number | null } } | null } }
          | { uid: string, sku: string | null, name: string | null, url_key: string | null, listing_attributes: Array<{ code: string, label: string, value: string } | null>, small_image: { url: string | null, label: string | null } | null, price_range: { minimum_price: { regular_price: { value: number | null }, final_price: { value: number | null } }, maximum_price: { final_price: { value: number | null } } | null } }
          | { uid: string, sku: string | null, name: string | null, url_key: string | null, listing_attributes: Array<{ code: string, label: string, value: string } | null>, small_image: { url: string | null, label: string | null } | null, price_range: { minimum_price: { regular_price: { value: number | null }, final_price: { value: number | null } }, maximum_price: { final_price: { value: number | null } } | null } }
          | { uid: string, sku: string | null, name: string | null, url_key: string | null, listing_attributes: Array<{ code: string, label: string, value: string } | null>, small_image: { url: string | null, label: string | null } | null, price_range: { minimum_price: { regular_price: { value: number | null }, final_price: { value: number | null } }, maximum_price: { final_price: { value: number | null } } | null } }
         | null> | null }
      | { uid: string, sku: string | null, related_products: Array<
          | { uid: string, sku: string | null, name: string | null, url_key: string | null, listing_attributes: Array<{ code: string, label: string, value: string } | null>, small_image: { url: string | null, label: string | null } | null, price_range: { minimum_price: { regular_price: { value: number | null }, final_price: { value: number | null } }, maximum_price: { final_price: { value: number | null } } | null } }
          | { uid: string, sku: string | null, name: string | null, url_key: string | null, configurable_options: Array<{ attribute_code: string | null, label: string | null, position: number | null, values: Array<{ uid: string | null, label: string | null, swatch_data:
                  | { __typename: 'ColorSwatchData', value: string | null }
                  | { __typename: 'ImageSwatchData', thumbnail: string | null, value: string | null }
                  | { __typename: 'TextSwatchData', value: string | null }
                 | null } | null> | null } | null> | null, listing_attributes: Array<{ code: string, label: string, value: string } | null>, small_image: { url: string | null, label: string | null } | null, price_range: { minimum_price: { regular_price: { value: number | null }, final_price: { value: number | null } }, maximum_price: { final_price: { value: number | null } } | null } }
          | { uid: string, sku: string | null, name: string | null, url_key: string | null, listing_attributes: Array<{ code: string, label: string, value: string } | null>, small_image: { url: string | null, label: string | null } | null, price_range: { minimum_price: { regular_price: { value: number | null }, final_price: { value: number | null } }, maximum_price: { final_price: { value: number | null } } | null } }
          | { uid: string, sku: string | null, name: string | null, url_key: string | null, listing_attributes: Array<{ code: string, label: string, value: string } | null>, small_image: { url: string | null, label: string | null } | null, price_range: { minimum_price: { regular_price: { value: number | null }, final_price: { value: number | null } }, maximum_price: { final_price: { value: number | null } } | null } }
          | { uid: string, sku: string | null, name: string | null, url_key: string | null, listing_attributes: Array<{ code: string, label: string, value: string } | null>, small_image: { url: string | null, label: string | null } | null, price_range: { minimum_price: { regular_price: { value: number | null }, final_price: { value: number | null } }, maximum_price: { final_price: { value: number | null } } | null } }
          | { uid: string, sku: string | null, name: string | null, url_key: string | null, listing_attributes: Array<{ code: string, label: string, value: string } | null>, small_image: { url: string | null, label: string | null } | null, price_range: { minimum_price: { regular_price: { value: number | null }, final_price: { value: number | null } }, maximum_price: { final_price: { value: number | null } } | null } }
         | null> | null, upsell_products: Array<
          | { uid: string, sku: string | null, name: string | null, url_key: string | null, listing_attributes: Array<{ code: string, label: string, value: string } | null>, small_image: { url: string | null, label: string | null } | null, price_range: { minimum_price: { regular_price: { value: number | null }, final_price: { value: number | null } }, maximum_price: { final_price: { value: number | null } } | null } }
          | { uid: string, sku: string | null, name: string | null, url_key: string | null, configurable_options: Array<{ attribute_code: string | null, label: string | null, position: number | null, values: Array<{ uid: string | null, label: string | null, swatch_data:
                  | { __typename: 'ColorSwatchData', value: string | null }
                  | { __typename: 'ImageSwatchData', thumbnail: string | null, value: string | null }
                  | { __typename: 'TextSwatchData', value: string | null }
                 | null } | null> | null } | null> | null, listing_attributes: Array<{ code: string, label: string, value: string } | null>, small_image: { url: string | null, label: string | null } | null, price_range: { minimum_price: { regular_price: { value: number | null }, final_price: { value: number | null } }, maximum_price: { final_price: { value: number | null } } | null } }
          | { uid: string, sku: string | null, name: string | null, url_key: string | null, listing_attributes: Array<{ code: string, label: string, value: string } | null>, small_image: { url: string | null, label: string | null } | null, price_range: { minimum_price: { regular_price: { value: number | null }, final_price: { value: number | null } }, maximum_price: { final_price: { value: number | null } } | null } }
          | { uid: string, sku: string | null, name: string | null, url_key: string | null, listing_attributes: Array<{ code: string, label: string, value: string } | null>, small_image: { url: string | null, label: string | null } | null, price_range: { minimum_price: { regular_price: { value: number | null }, final_price: { value: number | null } }, maximum_price: { final_price: { value: number | null } } | null } }
          | { uid: string, sku: string | null, name: string | null, url_key: string | null, listing_attributes: Array<{ code: string, label: string, value: string } | null>, small_image: { url: string | null, label: string | null } | null, price_range: { minimum_price: { regular_price: { value: number | null }, final_price: { value: number | null } }, maximum_price: { final_price: { value: number | null } } | null } }
          | { uid: string, sku: string | null, name: string | null, url_key: string | null, listing_attributes: Array<{ code: string, label: string, value: string } | null>, small_image: { url: string | null, label: string | null } | null, price_range: { minimum_price: { regular_price: { value: number | null }, final_price: { value: number | null } }, maximum_price: { final_price: { value: number | null } } | null } }
         | null> | null }
      | { uid: string, sku: string | null, related_products: Array<
          | { uid: string, sku: string | null, name: string | null, url_key: string | null, listing_attributes: Array<{ code: string, label: string, value: string } | null>, small_image: { url: string | null, label: string | null } | null, price_range: { minimum_price: { regular_price: { value: number | null }, final_price: { value: number | null } }, maximum_price: { final_price: { value: number | null } } | null } }
          | { uid: string, sku: string | null, name: string | null, url_key: string | null, configurable_options: Array<{ attribute_code: string | null, label: string | null, position: number | null, values: Array<{ uid: string | null, label: string | null, swatch_data:
                  | { __typename: 'ColorSwatchData', value: string | null }
                  | { __typename: 'ImageSwatchData', thumbnail: string | null, value: string | null }
                  | { __typename: 'TextSwatchData', value: string | null }
                 | null } | null> | null } | null> | null, listing_attributes: Array<{ code: string, label: string, value: string } | null>, small_image: { url: string | null, label: string | null } | null, price_range: { minimum_price: { regular_price: { value: number | null }, final_price: { value: number | null } }, maximum_price: { final_price: { value: number | null } } | null } }
          | { uid: string, sku: string | null, name: string | null, url_key: string | null, listing_attributes: Array<{ code: string, label: string, value: string } | null>, small_image: { url: string | null, label: string | null } | null, price_range: { minimum_price: { regular_price: { value: number | null }, final_price: { value: number | null } }, maximum_price: { final_price: { value: number | null } } | null } }
          | { uid: string, sku: string | null, name: string | null, url_key: string | null, listing_attributes: Array<{ code: string, label: string, value: string } | null>, small_image: { url: string | null, label: string | null } | null, price_range: { minimum_price: { regular_price: { value: number | null }, final_price: { value: number | null } }, maximum_price: { final_price: { value: number | null } } | null } }
          | { uid: string, sku: string | null, name: string | null, url_key: string | null, listing_attributes: Array<{ code: string, label: string, value: string } | null>, small_image: { url: string | null, label: string | null } | null, price_range: { minimum_price: { regular_price: { value: number | null }, final_price: { value: number | null } }, maximum_price: { final_price: { value: number | null } } | null } }
          | { uid: string, sku: string | null, name: string | null, url_key: string | null, listing_attributes: Array<{ code: string, label: string, value: string } | null>, small_image: { url: string | null, label: string | null } | null, price_range: { minimum_price: { regular_price: { value: number | null }, final_price: { value: number | null } }, maximum_price: { final_price: { value: number | null } } | null } }
         | null> | null, upsell_products: Array<
          | { uid: string, sku: string | null, name: string | null, url_key: string | null, listing_attributes: Array<{ code: string, label: string, value: string } | null>, small_image: { url: string | null, label: string | null } | null, price_range: { minimum_price: { regular_price: { value: number | null }, final_price: { value: number | null } }, maximum_price: { final_price: { value: number | null } } | null } }
          | { uid: string, sku: string | null, name: string | null, url_key: string | null, configurable_options: Array<{ attribute_code: string | null, label: string | null, position: number | null, values: Array<{ uid: string | null, label: string | null, swatch_data:
                  | { __typename: 'ColorSwatchData', value: string | null }
                  | { __typename: 'ImageSwatchData', thumbnail: string | null, value: string | null }
                  | { __typename: 'TextSwatchData', value: string | null }
                 | null } | null> | null } | null> | null, listing_attributes: Array<{ code: string, label: string, value: string } | null>, small_image: { url: string | null, label: string | null } | null, price_range: { minimum_price: { regular_price: { value: number | null }, final_price: { value: number | null } }, maximum_price: { final_price: { value: number | null } } | null } }
          | { uid: string, sku: string | null, name: string | null, url_key: string | null, listing_attributes: Array<{ code: string, label: string, value: string } | null>, small_image: { url: string | null, label: string | null } | null, price_range: { minimum_price: { regular_price: { value: number | null }, final_price: { value: number | null } }, maximum_price: { final_price: { value: number | null } } | null } }
          | { uid: string, sku: string | null, name: string | null, url_key: string | null, listing_attributes: Array<{ code: string, label: string, value: string } | null>, small_image: { url: string | null, label: string | null } | null, price_range: { minimum_price: { regular_price: { value: number | null }, final_price: { value: number | null } }, maximum_price: { final_price: { value: number | null } } | null } }
          | { uid: string, sku: string | null, name: string | null, url_key: string | null, listing_attributes: Array<{ code: string, label: string, value: string } | null>, small_image: { url: string | null, label: string | null } | null, price_range: { minimum_price: { regular_price: { value: number | null }, final_price: { value: number | null } }, maximum_price: { final_price: { value: number | null } } | null } }
          | { uid: string, sku: string | null, name: string | null, url_key: string | null, listing_attributes: Array<{ code: string, label: string, value: string } | null>, small_image: { url: string | null, label: string | null } | null, price_range: { minimum_price: { regular_price: { value: number | null }, final_price: { value: number | null } }, maximum_price: { final_price: { value: number | null } } | null } }
         | null> | null }
      | { uid: string, sku: string | null, related_products: Array<
          | { uid: string, sku: string | null, name: string | null, url_key: string | null, listing_attributes: Array<{ code: string, label: string, value: string } | null>, small_image: { url: string | null, label: string | null } | null, price_range: { minimum_price: { regular_price: { value: number | null }, final_price: { value: number | null } }, maximum_price: { final_price: { value: number | null } } | null } }
          | { uid: string, sku: string | null, name: string | null, url_key: string | null, configurable_options: Array<{ attribute_code: string | null, label: string | null, position: number | null, values: Array<{ uid: string | null, label: string | null, swatch_data:
                  | { __typename: 'ColorSwatchData', value: string | null }
                  | { __typename: 'ImageSwatchData', thumbnail: string | null, value: string | null }
                  | { __typename: 'TextSwatchData', value: string | null }
                 | null } | null> | null } | null> | null, listing_attributes: Array<{ code: string, label: string, value: string } | null>, small_image: { url: string | null, label: string | null } | null, price_range: { minimum_price: { regular_price: { value: number | null }, final_price: { value: number | null } }, maximum_price: { final_price: { value: number | null } } | null } }
          | { uid: string, sku: string | null, name: string | null, url_key: string | null, listing_attributes: Array<{ code: string, label: string, value: string } | null>, small_image: { url: string | null, label: string | null } | null, price_range: { minimum_price: { regular_price: { value: number | null }, final_price: { value: number | null } }, maximum_price: { final_price: { value: number | null } } | null } }
          | { uid: string, sku: string | null, name: string | null, url_key: string | null, listing_attributes: Array<{ code: string, label: string, value: string } | null>, small_image: { url: string | null, label: string | null } | null, price_range: { minimum_price: { regular_price: { value: number | null }, final_price: { value: number | null } }, maximum_price: { final_price: { value: number | null } } | null } }
          | { uid: string, sku: string | null, name: string | null, url_key: string | null, listing_attributes: Array<{ code: string, label: string, value: string } | null>, small_image: { url: string | null, label: string | null } | null, price_range: { minimum_price: { regular_price: { value: number | null }, final_price: { value: number | null } }, maximum_price: { final_price: { value: number | null } } | null } }
          | { uid: string, sku: string | null, name: string | null, url_key: string | null, listing_attributes: Array<{ code: string, label: string, value: string } | null>, small_image: { url: string | null, label: string | null } | null, price_range: { minimum_price: { regular_price: { value: number | null }, final_price: { value: number | null } }, maximum_price: { final_price: { value: number | null } } | null } }
         | null> | null, upsell_products: Array<
          | { uid: string, sku: string | null, name: string | null, url_key: string | null, listing_attributes: Array<{ code: string, label: string, value: string } | null>, small_image: { url: string | null, label: string | null } | null, price_range: { minimum_price: { regular_price: { value: number | null }, final_price: { value: number | null } }, maximum_price: { final_price: { value: number | null } } | null } }
          | { uid: string, sku: string | null, name: string | null, url_key: string | null, configurable_options: Array<{ attribute_code: string | null, label: string | null, position: number | null, values: Array<{ uid: string | null, label: string | null, swatch_data:
                  | { __typename: 'ColorSwatchData', value: string | null }
                  | { __typename: 'ImageSwatchData', thumbnail: string | null, value: string | null }
                  | { __typename: 'TextSwatchData', value: string | null }
                 | null } | null> | null } | null> | null, listing_attributes: Array<{ code: string, label: string, value: string } | null>, small_image: { url: string | null, label: string | null } | null, price_range: { minimum_price: { regular_price: { value: number | null }, final_price: { value: number | null } }, maximum_price: { final_price: { value: number | null } } | null } }
          | { uid: string, sku: string | null, name: string | null, url_key: string | null, listing_attributes: Array<{ code: string, label: string, value: string } | null>, small_image: { url: string | null, label: string | null } | null, price_range: { minimum_price: { regular_price: { value: number | null }, final_price: { value: number | null } }, maximum_price: { final_price: { value: number | null } } | null } }
          | { uid: string, sku: string | null, name: string | null, url_key: string | null, listing_attributes: Array<{ code: string, label: string, value: string } | null>, small_image: { url: string | null, label: string | null } | null, price_range: { minimum_price: { regular_price: { value: number | null }, final_price: { value: number | null } }, maximum_price: { final_price: { value: number | null } } | null } }
          | { uid: string, sku: string | null, name: string | null, url_key: string | null, listing_attributes: Array<{ code: string, label: string, value: string } | null>, small_image: { url: string | null, label: string | null } | null, price_range: { minimum_price: { regular_price: { value: number | null }, final_price: { value: number | null } }, maximum_price: { final_price: { value: number | null } } | null } }
          | { uid: string, sku: string | null, name: string | null, url_key: string | null, listing_attributes: Array<{ code: string, label: string, value: string } | null>, small_image: { url: string | null, label: string | null } | null, price_range: { minimum_price: { regular_price: { value: number | null }, final_price: { value: number | null } }, maximum_price: { final_price: { value: number | null } } | null } }
         | null> | null }
      | { uid: string, sku: string | null, related_products: Array<
          | { uid: string, sku: string | null, name: string | null, url_key: string | null, listing_attributes: Array<{ code: string, label: string, value: string } | null>, small_image: { url: string | null, label: string | null } | null, price_range: { minimum_price: { regular_price: { value: number | null }, final_price: { value: number | null } }, maximum_price: { final_price: { value: number | null } } | null } }
          | { uid: string, sku: string | null, name: string | null, url_key: string | null, configurable_options: Array<{ attribute_code: string | null, label: string | null, position: number | null, values: Array<{ uid: string | null, label: string | null, swatch_data:
                  | { __typename: 'ColorSwatchData', value: string | null }
                  | { __typename: 'ImageSwatchData', thumbnail: string | null, value: string | null }
                  | { __typename: 'TextSwatchData', value: string | null }
                 | null } | null> | null } | null> | null, listing_attributes: Array<{ code: string, label: string, value: string } | null>, small_image: { url: string | null, label: string | null } | null, price_range: { minimum_price: { regular_price: { value: number | null }, final_price: { value: number | null } }, maximum_price: { final_price: { value: number | null } } | null } }
          | { uid: string, sku: string | null, name: string | null, url_key: string | null, listing_attributes: Array<{ code: string, label: string, value: string } | null>, small_image: { url: string | null, label: string | null } | null, price_range: { minimum_price: { regular_price: { value: number | null }, final_price: { value: number | null } }, maximum_price: { final_price: { value: number | null } } | null } }
          | { uid: string, sku: string | null, name: string | null, url_key: string | null, listing_attributes: Array<{ code: string, label: string, value: string } | null>, small_image: { url: string | null, label: string | null } | null, price_range: { minimum_price: { regular_price: { value: number | null }, final_price: { value: number | null } }, maximum_price: { final_price: { value: number | null } } | null } }
          | { uid: string, sku: string | null, name: string | null, url_key: string | null, listing_attributes: Array<{ code: string, label: string, value: string } | null>, small_image: { url: string | null, label: string | null } | null, price_range: { minimum_price: { regular_price: { value: number | null }, final_price: { value: number | null } }, maximum_price: { final_price: { value: number | null } } | null } }
          | { uid: string, sku: string | null, name: string | null, url_key: string | null, listing_attributes: Array<{ code: string, label: string, value: string } | null>, small_image: { url: string | null, label: string | null } | null, price_range: { minimum_price: { regular_price: { value: number | null }, final_price: { value: number | null } }, maximum_price: { final_price: { value: number | null } } | null } }
         | null> | null, upsell_products: Array<
          | { uid: string, sku: string | null, name: string | null, url_key: string | null, listing_attributes: Array<{ code: string, label: string, value: string } | null>, small_image: { url: string | null, label: string | null } | null, price_range: { minimum_price: { regular_price: { value: number | null }, final_price: { value: number | null } }, maximum_price: { final_price: { value: number | null } } | null } }
          | { uid: string, sku: string | null, name: string | null, url_key: string | null, configurable_options: Array<{ attribute_code: string | null, label: string | null, position: number | null, values: Array<{ uid: string | null, label: string | null, swatch_data:
                  | { __typename: 'ColorSwatchData', value: string | null }
                  | { __typename: 'ImageSwatchData', thumbnail: string | null, value: string | null }
                  | { __typename: 'TextSwatchData', value: string | null }
                 | null } | null> | null } | null> | null, listing_attributes: Array<{ code: string, label: string, value: string } | null>, small_image: { url: string | null, label: string | null } | null, price_range: { minimum_price: { regular_price: { value: number | null }, final_price: { value: number | null } }, maximum_price: { final_price: { value: number | null } } | null } }
          | { uid: string, sku: string | null, name: string | null, url_key: string | null, listing_attributes: Array<{ code: string, label: string, value: string } | null>, small_image: { url: string | null, label: string | null } | null, price_range: { minimum_price: { regular_price: { value: number | null }, final_price: { value: number | null } }, maximum_price: { final_price: { value: number | null } } | null } }
          | { uid: string, sku: string | null, name: string | null, url_key: string | null, listing_attributes: Array<{ code: string, label: string, value: string } | null>, small_image: { url: string | null, label: string | null } | null, price_range: { minimum_price: { regular_price: { value: number | null }, final_price: { value: number | null } }, maximum_price: { final_price: { value: number | null } } | null } }
          | { uid: string, sku: string | null, name: string | null, url_key: string | null, listing_attributes: Array<{ code: string, label: string, value: string } | null>, small_image: { url: string | null, label: string | null } | null, price_range: { minimum_price: { regular_price: { value: number | null }, final_price: { value: number | null } }, maximum_price: { final_price: { value: number | null } } | null } }
          | { uid: string, sku: string | null, name: string | null, url_key: string | null, listing_attributes: Array<{ code: string, label: string, value: string } | null>, small_image: { url: string | null, label: string | null } | null, price_range: { minimum_price: { regular_price: { value: number | null }, final_price: { value: number | null } }, maximum_price: { final_price: { value: number | null } } | null } }
         | null> | null }
      | { uid: string, sku: string | null, related_products: Array<
          | { uid: string, sku: string | null, name: string | null, url_key: string | null, listing_attributes: Array<{ code: string, label: string, value: string } | null>, small_image: { url: string | null, label: string | null } | null, price_range: { minimum_price: { regular_price: { value: number | null }, final_price: { value: number | null } }, maximum_price: { final_price: { value: number | null } } | null } }
          | { uid: string, sku: string | null, name: string | null, url_key: string | null, configurable_options: Array<{ attribute_code: string | null, label: string | null, position: number | null, values: Array<{ uid: string | null, label: string | null, swatch_data:
                  | { __typename: 'ColorSwatchData', value: string | null }
                  | { __typename: 'ImageSwatchData', thumbnail: string | null, value: string | null }
                  | { __typename: 'TextSwatchData', value: string | null }
                 | null } | null> | null } | null> | null, listing_attributes: Array<{ code: string, label: string, value: string } | null>, small_image: { url: string | null, label: string | null } | null, price_range: { minimum_price: { regular_price: { value: number | null }, final_price: { value: number | null } }, maximum_price: { final_price: { value: number | null } } | null } }
          | { uid: string, sku: string | null, name: string | null, url_key: string | null, listing_attributes: Array<{ code: string, label: string, value: string } | null>, small_image: { url: string | null, label: string | null } | null, price_range: { minimum_price: { regular_price: { value: number | null }, final_price: { value: number | null } }, maximum_price: { final_price: { value: number | null } } | null } }
          | { uid: string, sku: string | null, name: string | null, url_key: string | null, listing_attributes: Array<{ code: string, label: string, value: string } | null>, small_image: { url: string | null, label: string | null } | null, price_range: { minimum_price: { regular_price: { value: number | null }, final_price: { value: number | null } }, maximum_price: { final_price: { value: number | null } } | null } }
          | { uid: string, sku: string | null, name: string | null, url_key: string | null, listing_attributes: Array<{ code: string, label: string, value: string } | null>, small_image: { url: string | null, label: string | null } | null, price_range: { minimum_price: { regular_price: { value: number | null }, final_price: { value: number | null } }, maximum_price: { final_price: { value: number | null } } | null } }
          | { uid: string, sku: string | null, name: string | null, url_key: string | null, listing_attributes: Array<{ code: string, label: string, value: string } | null>, small_image: { url: string | null, label: string | null } | null, price_range: { minimum_price: { regular_price: { value: number | null }, final_price: { value: number | null } }, maximum_price: { final_price: { value: number | null } } | null } }
         | null> | null, upsell_products: Array<
          | { uid: string, sku: string | null, name: string | null, url_key: string | null, listing_attributes: Array<{ code: string, label: string, value: string } | null>, small_image: { url: string | null, label: string | null } | null, price_range: { minimum_price: { regular_price: { value: number | null }, final_price: { value: number | null } }, maximum_price: { final_price: { value: number | null } } | null } }
          | { uid: string, sku: string | null, name: string | null, url_key: string | null, configurable_options: Array<{ attribute_code: string | null, label: string | null, position: number | null, values: Array<{ uid: string | null, label: string | null, swatch_data:
                  | { __typename: 'ColorSwatchData', value: string | null }
                  | { __typename: 'ImageSwatchData', thumbnail: string | null, value: string | null }
                  | { __typename: 'TextSwatchData', value: string | null }
                 | null } | null> | null } | null> | null, listing_attributes: Array<{ code: string, label: string, value: string } | null>, small_image: { url: string | null, label: string | null } | null, price_range: { minimum_price: { regular_price: { value: number | null }, final_price: { value: number | null } }, maximum_price: { final_price: { value: number | null } } | null } }
          | { uid: string, sku: string | null, name: string | null, url_key: string | null, listing_attributes: Array<{ code: string, label: string, value: string } | null>, small_image: { url: string | null, label: string | null } | null, price_range: { minimum_price: { regular_price: { value: number | null }, final_price: { value: number | null } }, maximum_price: { final_price: { value: number | null } } | null } }
          | { uid: string, sku: string | null, name: string | null, url_key: string | null, listing_attributes: Array<{ code: string, label: string, value: string } | null>, small_image: { url: string | null, label: string | null } | null, price_range: { minimum_price: { regular_price: { value: number | null }, final_price: { value: number | null } }, maximum_price: { final_price: { value: number | null } } | null } }
          | { uid: string, sku: string | null, name: string | null, url_key: string | null, listing_attributes: Array<{ code: string, label: string, value: string } | null>, small_image: { url: string | null, label: string | null } | null, price_range: { minimum_price: { regular_price: { value: number | null }, final_price: { value: number | null } }, maximum_price: { final_price: { value: number | null } } | null } }
          | { uid: string, sku: string | null, name: string | null, url_key: string | null, listing_attributes: Array<{ code: string, label: string, value: string } | null>, small_image: { url: string | null, label: string | null } | null, price_range: { minimum_price: { regular_price: { value: number | null }, final_price: { value: number | null } }, maximum_price: { final_price: { value: number | null } } | null } }
         | null> | null }
     | null> | null } | null };

export type RouteQueryVariables = Exact<{
  url: string;
}>;


export type RouteQuery = { route:
    | { __typename: 'BundleProduct', uid: string, sku: string | null, url_key: string | null, type: UrlRewriteEntityTypeEnum | null, relative_url: string | null, redirect_code: number }
    | { __typename: 'CategoryTree', uid: string, url_key: string | null, url_path: string | null, type: UrlRewriteEntityTypeEnum | null, relative_url: string | null, redirect_code: number }
    | { __typename: 'CmsPage', identifier: string | null, page_id: number | null, type: UrlRewriteEntityTypeEnum | null, relative_url: string | null, redirect_code: number }
    | { __typename: 'ConfigurableProduct', uid: string, sku: string | null, url_key: string | null, type: UrlRewriteEntityTypeEnum | null, relative_url: string | null, redirect_code: number }
    | { __typename: 'DownloadableProduct', uid: string, sku: string | null, url_key: string | null, type: UrlRewriteEntityTypeEnum | null, relative_url: string | null, redirect_code: number }
    | { __typename: 'GroupedProduct', uid: string, sku: string | null, url_key: string | null, type: UrlRewriteEntityTypeEnum | null, relative_url: string | null, redirect_code: number }
    | { __typename: 'RoutableUrl', type: UrlRewriteEntityTypeEnum | null, relative_url: string | null, redirect_code: number }
    | { __typename: 'SimpleProduct', uid: string, sku: string | null, url_key: string | null, type: UrlRewriteEntityTypeEnum | null, relative_url: string | null, redirect_code: number }
    | { __typename: 'VirtualProduct', uid: string, sku: string | null, url_key: string | null, type: UrlRewriteEntityTypeEnum | null, relative_url: string | null, redirect_code: number }
   | null };

export type CmsPageQueryVariables = Exact<{
  identifier: string;
}>;


export type CmsPageQuery = { cmsPage: { page_id: number | null, identifier: string | null, title: string | null, meta_title: string | null, content_heading: string | null, meta_description: string | null, blocks_json: string | null, blocks_version: number | null } | null };

export type CmsBlockQueryVariables = Exact<{
  identifier: string;
}>;


export type CmsBlockQuery = { cmsBlocks: { items: Array<{ block_id: number | null, identifier: string | null, blocks_json: string | null, blocks_version: number | null } | null> | null } | null };

export type EditorProductSearchQueryVariables = Exact<{
  search: string;
  pageSize: number;
  currentPage: number;
}>;


export type EditorProductSearchQuery = { products: { total_count: number | null, page_info: { current_page: number | null, total_pages: number | null } | null, items: Array<
      | { uid: string, sku: string | null, name: string | null, small_image: { url: string | null } | null }
      | { uid: string, sku: string | null, name: string | null, small_image: { url: string | null } | null }
      | { uid: string, sku: string | null, name: string | null, small_image: { url: string | null } | null }
      | { uid: string, sku: string | null, name: string | null, small_image: { url: string | null } | null }
      | { uid: string, sku: string | null, name: string | null, small_image: { url: string | null } | null }
      | { uid: string, sku: string | null, name: string | null, small_image: { url: string | null } | null }
     | null> | null } | null };

export type EditorProductsBySkuQueryVariables = Exact<{
  skus: Array<string> | string;
  pageSize: number;
}>;


export type EditorProductsBySkuQuery = { products: { items: Array<
      | { uid: string, sku: string | null, name: string | null, url_key: string | null, listing_attributes: Array<{ code: string, label: string, value: string } | null>, small_image: { url: string | null, label: string | null } | null, price_range: { minimum_price: { regular_price: { value: number | null }, final_price: { value: number | null } }, maximum_price: { final_price: { value: number | null } } | null } }
      | { uid: string, sku: string | null, name: string | null, url_key: string | null, configurable_options: Array<{ attribute_code: string | null, label: string | null, position: number | null, values: Array<{ uid: string | null, label: string | null, swatch_data:
              | { __typename: 'ColorSwatchData', value: string | null }
              | { __typename: 'ImageSwatchData', thumbnail: string | null, value: string | null }
              | { __typename: 'TextSwatchData', value: string | null }
             | null } | null> | null } | null> | null, listing_attributes: Array<{ code: string, label: string, value: string } | null>, small_image: { url: string | null, label: string | null } | null, price_range: { minimum_price: { regular_price: { value: number | null }, final_price: { value: number | null } }, maximum_price: { final_price: { value: number | null } } | null } }
      | { uid: string, sku: string | null, name: string | null, url_key: string | null, listing_attributes: Array<{ code: string, label: string, value: string } | null>, small_image: { url: string | null, label: string | null } | null, price_range: { minimum_price: { regular_price: { value: number | null }, final_price: { value: number | null } }, maximum_price: { final_price: { value: number | null } } | null } }
      | { uid: string, sku: string | null, name: string | null, url_key: string | null, listing_attributes: Array<{ code: string, label: string, value: string } | null>, small_image: { url: string | null, label: string | null } | null, price_range: { minimum_price: { regular_price: { value: number | null }, final_price: { value: number | null } }, maximum_price: { final_price: { value: number | null } } | null } }
      | { uid: string, sku: string | null, name: string | null, url_key: string | null, listing_attributes: Array<{ code: string, label: string, value: string } | null>, small_image: { url: string | null, label: string | null } | null, price_range: { minimum_price: { regular_price: { value: number | null }, final_price: { value: number | null } }, maximum_price: { final_price: { value: number | null } } | null } }
      | { uid: string, sku: string | null, name: string | null, url_key: string | null, listing_attributes: Array<{ code: string, label: string, value: string } | null>, small_image: { url: string | null, label: string | null } | null, price_range: { minimum_price: { regular_price: { value: number | null }, final_price: { value: number | null } }, maximum_price: { final_price: { value: number | null } } | null } }
     | null> | null } | null };

export type EditorCategoriesByUidQueryVariables = Exact<{
  uids: Array<string> | string;
  pageSize: number;
}>;


export type EditorCategoriesByUidQuery = { categories: { items: Array<{ uid: string, name: string | null, url_path: string | null, image: string | null } | null> | null } | null };

export type EditorCategorySearchQueryVariables = Exact<{
  search: string;
  pageSize: number;
  currentPage: number;
}>;


export type EditorCategorySearchQuery = { categories: { total_count: number | null, page_info: { current_page: number | null, total_pages: number | null } | null, items: Array<{ uid: string, name: string | null, url_path: string | null, breadcrumbs: Array<{ category_name: string | null } | null> | null } | null> | null } | null };

export type ContactUsMutationVariables = Exact<{
  input: ContactUsInput;
}>;


export type ContactUsMutation = { contactUs: { status: boolean } | null };

export type GenerateCustomerTokenMutationVariables = Exact<{
  email: string;
  password: string;
}>;


export type GenerateCustomerTokenMutation = { generateCustomerToken: { token: string | null } | null };

export type RevokeCustomerTokenMutationVariables = Exact<{ [key: string]: never; }>;


export type RevokeCustomerTokenMutation = { revokeCustomerToken: { result: boolean } | null };

export type CreateCustomerMutationVariables = Exact<{
  input: CustomerCreateInput;
}>;


export type CreateCustomerMutation = { createCustomerV2: { customer: { email: string | null } } | null };

export type RequestPasswordResetMutationVariables = Exact<{
  email: string;
}>;


export type RequestPasswordResetMutation = { requestPasswordResetEmail: boolean | null };

export type ResetPasswordMutationVariables = Exact<{
  email: string;
  token: string;
  password: string;
}>;


export type ResetPasswordMutation = { resetPassword: boolean | null };

export type ConfirmEmailMutationVariables = Exact<{
  email: string;
  key: string;
}>;


export type ConfirmEmailMutation = { confirmEmail: { customer: { email: string | null } } | null };

export type ConfirmNewsletterSubscriptionMutationVariables = Exact<{
  id: number;
  code: string;
}>;


export type ConfirmNewsletterSubscriptionMutation = { confirmNewsletterSubscription: { status: SubscriptionStatusesEnum } };

export type UnsubscribeNewsletterByCodeMutationVariables = Exact<{
  id: number;
  code: string;
}>;


export type UnsubscribeNewsletterByCodeMutation = { unsubscribeNewsletterByCode: { status: SubscriptionStatusesEnum } };

export type ResendConfirmationEmailMutationVariables = Exact<{
  email: string;
}>;


export type ResendConfirmationEmailMutation = { resendConfirmationEmail: boolean | null };

export type CustomerProfileQueryVariables = Exact<{ [key: string]: never; }>;


export type CustomerProfileQuery = { customer: { firstname: string | null, lastname: string | null, email: string | null } | null };

export type AccountAddressFieldsFragment = { id: number | null, uid: string | null, firstname: string | null, lastname: string | null, company: string | null, street: Array<string | null> | null, city: string | null, postcode: string | null, country_code: CountryCodeEnum | null, telephone: string | null, default_shipping: boolean | null, default_billing: boolean | null, region: { region_code: string | null, region: string | null, region_id: number | null } | null };

export type AccountCustomerQueryVariables = Exact<{ [key: string]: never; }>;


export type AccountCustomerQuery = { customer: { firstname: string | null, lastname: string | null, email: string | null, is_subscribed: boolean | null, addresses: Array<{ id: number | null, uid: string | null, firstname: string | null, lastname: string | null, company: string | null, street: Array<string | null> | null, city: string | null, postcode: string | null, country_code: CountryCodeEnum | null, telephone: string | null, default_shipping: boolean | null, default_billing: boolean | null, region: { region_code: string | null, region: string | null, region_id: number | null } | null } | null> | null } | null };

export type OrderSummaryFieldsFragment = { number: string, order_date: string, status: string, available_actions: Array<OrderActionType | null>, total: { grand_total: { value: number | null, currency: CurrencyEnum | null } } | null, shipping_address: { firstname: string, lastname: string } | null, shipments: Array<{ number: string, tracking: Array<{ title: string, number: string | null } | null> | null } | null> | null, credit_memos: Array<{ number: string } | null> | null, items: Array<
    | { id: string, product_name: string | null, quantity_ordered: number | null, quantity_canceled: number | null, product:
        | { sku: string | null, thumbnail: { url: string | null, label: string | null } | null }
        | { sku: string | null, thumbnail: { url: string | null, label: string | null } | null }
        | { sku: string | null, thumbnail: { url: string | null, label: string | null } | null }
        | { sku: string | null, thumbnail: { url: string | null, label: string | null } | null }
        | { sku: string | null, thumbnail: { url: string | null, label: string | null } | null }
        | { sku: string | null, thumbnail: { url: string | null, label: string | null } | null }
       | null }
    | { id: string, product_name: string | null, quantity_ordered: number | null, quantity_canceled: number | null, product:
        | { sku: string | null, thumbnail: { url: string | null, label: string | null } | null }
        | { sku: string | null, thumbnail: { url: string | null, label: string | null } | null }
        | { sku: string | null, thumbnail: { url: string | null, label: string | null } | null }
        | { sku: string | null, thumbnail: { url: string | null, label: string | null } | null }
        | { sku: string | null, thumbnail: { url: string | null, label: string | null } | null }
        | { sku: string | null, thumbnail: { url: string | null, label: string | null } | null }
       | null }
    | { id: string, product_name: string | null, quantity_ordered: number | null, quantity_canceled: number | null, product:
        | { sku: string | null, thumbnail: { url: string | null, label: string | null } | null }
        | { sku: string | null, thumbnail: { url: string | null, label: string | null } | null }
        | { sku: string | null, thumbnail: { url: string | null, label: string | null } | null }
        | { sku: string | null, thumbnail: { url: string | null, label: string | null } | null }
        | { sku: string | null, thumbnail: { url: string | null, label: string | null } | null }
        | { sku: string | null, thumbnail: { url: string | null, label: string | null } | null }
       | null }
    | { id: string, product_name: string | null, quantity_ordered: number | null, quantity_canceled: number | null, product:
        | { sku: string | null, thumbnail: { url: string | null, label: string | null } | null }
        | { sku: string | null, thumbnail: { url: string | null, label: string | null } | null }
        | { sku: string | null, thumbnail: { url: string | null, label: string | null } | null }
        | { sku: string | null, thumbnail: { url: string | null, label: string | null } | null }
        | { sku: string | null, thumbnail: { url: string | null, label: string | null } | null }
        | { sku: string | null, thumbnail: { url: string | null, label: string | null } | null }
       | null }
   | null> | null };

export type AccountOrdersQueryVariables = Exact<{
  pageSize: number;
  currentPage: number;
}>;


export type AccountOrdersQuery = { customer: { orders: { items: Array<{ number: string, order_date: string, status: string, available_actions: Array<OrderActionType | null>, total: { grand_total: { value: number | null, currency: CurrencyEnum | null } } | null, shipping_address: { firstname: string, lastname: string } | null, shipments: Array<{ number: string, tracking: Array<{ title: string, number: string | null } | null> | null } | null> | null, credit_memos: Array<{ number: string } | null> | null, items: Array<
          | { id: string, product_name: string | null, quantity_ordered: number | null, quantity_canceled: number | null, product:
              | { sku: string | null, thumbnail: { url: string | null, label: string | null } | null }
              | { sku: string | null, thumbnail: { url: string | null, label: string | null } | null }
              | { sku: string | null, thumbnail: { url: string | null, label: string | null } | null }
              | { sku: string | null, thumbnail: { url: string | null, label: string | null } | null }
              | { sku: string | null, thumbnail: { url: string | null, label: string | null } | null }
              | { sku: string | null, thumbnail: { url: string | null, label: string | null } | null }
             | null }
          | { id: string, product_name: string | null, quantity_ordered: number | null, quantity_canceled: number | null, product:
              | { sku: string | null, thumbnail: { url: string | null, label: string | null } | null }
              | { sku: string | null, thumbnail: { url: string | null, label: string | null } | null }
              | { sku: string | null, thumbnail: { url: string | null, label: string | null } | null }
              | { sku: string | null, thumbnail: { url: string | null, label: string | null } | null }
              | { sku: string | null, thumbnail: { url: string | null, label: string | null } | null }
              | { sku: string | null, thumbnail: { url: string | null, label: string | null } | null }
             | null }
          | { id: string, product_name: string | null, quantity_ordered: number | null, quantity_canceled: number | null, product:
              | { sku: string | null, thumbnail: { url: string | null, label: string | null } | null }
              | { sku: string | null, thumbnail: { url: string | null, label: string | null } | null }
              | { sku: string | null, thumbnail: { url: string | null, label: string | null } | null }
              | { sku: string | null, thumbnail: { url: string | null, label: string | null } | null }
              | { sku: string | null, thumbnail: { url: string | null, label: string | null } | null }
              | { sku: string | null, thumbnail: { url: string | null, label: string | null } | null }
             | null }
          | { id: string, product_name: string | null, quantity_ordered: number | null, quantity_canceled: number | null, product:
              | { sku: string | null, thumbnail: { url: string | null, label: string | null } | null }
              | { sku: string | null, thumbnail: { url: string | null, label: string | null } | null }
              | { sku: string | null, thumbnail: { url: string | null, label: string | null } | null }
              | { sku: string | null, thumbnail: { url: string | null, label: string | null } | null }
              | { sku: string | null, thumbnail: { url: string | null, label: string | null } | null }
              | { sku: string | null, thumbnail: { url: string | null, label: string | null } | null }
             | null }
         | null> | null } | null>, page_info: { current_page: number | null, total_pages: number | null } | null } | null } | null };

export type AccountOrderQueryVariables = Exact<{
  number: string;
}>;


export type AccountOrderQuery = { customer: { orders: { items: Array<{ shipping_method: string | null, number: string, order_date: string, status: string, available_actions: Array<OrderActionType | null>, payment_methods: Array<{ name: string } | null> | null, shipping_address: { firstname: string, lastname: string, company: string | null, street: Array<string | null>, city: string, region: string | null, postcode: string | null, country_code: CountryCodeEnum | null } | null, items: Array<
          | { id: string, product_name: string | null, product_sku: string, product_url_key: string | null, quantity_ordered: number | null, quantity_canceled: number | null, selected_options: Array<{ label: string, value: string } | null> | null, prices: { price: { value: number | null, currency: CurrencyEnum | null }, row_total: { value: number | null, currency: CurrencyEnum | null } } | null, product:
              | { sku: string | null, thumbnail: { url: string | null, label: string | null } | null }
              | { sku: string | null, thumbnail: { url: string | null, label: string | null } | null }
              | { sku: string | null, thumbnail: { url: string | null, label: string | null } | null }
              | { sku: string | null, thumbnail: { url: string | null, label: string | null } | null }
              | { sku: string | null, thumbnail: { url: string | null, label: string | null } | null }
              | { sku: string | null, thumbnail: { url: string | null, label: string | null } | null }
             | null }
          | { id: string, product_name: string | null, product_sku: string, product_url_key: string | null, quantity_ordered: number | null, quantity_canceled: number | null, selected_options: Array<{ label: string, value: string } | null> | null, prices: { price: { value: number | null, currency: CurrencyEnum | null }, row_total: { value: number | null, currency: CurrencyEnum | null } } | null, product:
              | { sku: string | null, thumbnail: { url: string | null, label: string | null } | null }
              | { sku: string | null, thumbnail: { url: string | null, label: string | null } | null }
              | { sku: string | null, thumbnail: { url: string | null, label: string | null } | null }
              | { sku: string | null, thumbnail: { url: string | null, label: string | null } | null }
              | { sku: string | null, thumbnail: { url: string | null, label: string | null } | null }
              | { sku: string | null, thumbnail: { url: string | null, label: string | null } | null }
             | null }
          | { id: string, product_name: string | null, product_sku: string, product_url_key: string | null, quantity_ordered: number | null, quantity_canceled: number | null, selected_options: Array<{ label: string, value: string } | null> | null, prices: { price: { value: number | null, currency: CurrencyEnum | null }, row_total: { value: number | null, currency: CurrencyEnum | null } } | null, product:
              | { sku: string | null, thumbnail: { url: string | null, label: string | null } | null }
              | { sku: string | null, thumbnail: { url: string | null, label: string | null } | null }
              | { sku: string | null, thumbnail: { url: string | null, label: string | null } | null }
              | { sku: string | null, thumbnail: { url: string | null, label: string | null } | null }
              | { sku: string | null, thumbnail: { url: string | null, label: string | null } | null }
              | { sku: string | null, thumbnail: { url: string | null, label: string | null } | null }
             | null }
          | { id: string, product_name: string | null, product_sku: string, product_url_key: string | null, quantity_ordered: number | null, quantity_canceled: number | null, selected_options: Array<{ label: string, value: string } | null> | null, prices: { price: { value: number | null, currency: CurrencyEnum | null }, row_total: { value: number | null, currency: CurrencyEnum | null } } | null, product:
              | { sku: string | null, thumbnail: { url: string | null, label: string | null } | null }
              | { sku: string | null, thumbnail: { url: string | null, label: string | null } | null }
              | { sku: string | null, thumbnail: { url: string | null, label: string | null } | null }
              | { sku: string | null, thumbnail: { url: string | null, label: string | null } | null }
              | { sku: string | null, thumbnail: { url: string | null, label: string | null } | null }
              | { sku: string | null, thumbnail: { url: string | null, label: string | null } | null }
             | null }
         | null> | null, total: { subtotal_excl_tax: { value: number | null, currency: CurrencyEnum | null }, total_shipping: { value: number | null, currency: CurrencyEnum | null }, total_tax: { value: number | null, currency: CurrencyEnum | null }, discounts: Array<{ label: string, amount: { value: number | null, currency: CurrencyEnum | null } } | null> | null, grand_total: { value: number | null, currency: CurrencyEnum | null } } | null, shipments: Array<{ number: string, tracking: Array<{ title: string, number: string | null } | null> | null } | null> | null, credit_memos: Array<{ number: string } | null> | null } | null> } | null } | null };

export type CreateAccountAddressMutationVariables = Exact<{
  input: CustomerAddressInput;
}>;


export type CreateAccountAddressMutation = { createCustomerAddress: { uid: string | null } | null };

export type UpdateAccountAddressMutationVariables = Exact<{
  uid: string | number;
  input: CustomerAddressInput;
}>;


export type UpdateAccountAddressMutation = { updateCustomerAddressV2: { uid: string | null } | null };

export type DeleteAccountAddressMutationVariables = Exact<{
  uid: string | number;
}>;


export type DeleteAccountAddressMutation = { deleteCustomerAddressV2: boolean | null };

export type UpdateAccountCustomerMutationVariables = Exact<{
  input: CustomerUpdateInput;
}>;


export type UpdateAccountCustomerMutation = { updateCustomerV2: { customer: { email: string | null } } | null };

export type UpdateAccountEmailMutationVariables = Exact<{
  email: string;
  password: string;
}>;


export type UpdateAccountEmailMutation = { updateCustomerEmail: { customer: { email: string | null } } | null };

export type ChangeAccountPasswordMutationVariables = Exact<{
  currentPassword: string;
  newPassword: string;
}>;


export type ChangeAccountPasswordMutation = { changeCustomerPassword: { email: string | null } | null };

export type ReorderAccountOrderMutationVariables = Exact<{
  number: string;
}>;


export type ReorderAccountOrderMutation = { reorderItems: { cart: { id: string }, userInputErrors: Array<{ message: string } | null> } | null };

export type SearchResultsQueryVariables = Exact<{
  search: string;
  filter?: ProductAttributeFilterInput | null | undefined;
  sort?: ProductAttributeSortInput | null | undefined;
  pageSize: number;
  currentPage: number;
}>;


export type SearchResultsQuery = { products: { total_count: number | null, page_info: { current_page: number | null, page_size: number | null, total_pages: number | null } | null, sort_fields: { default: string | null, options: Array<{ label: string | null, value: string | null } | null> | null } | null, aggregations: Array<{ attribute_code: string, label: string | null, options: Array<{ label: string | null, value: string, count: number | null, swatch_data:
          | { __typename: 'ColorSwatchData', value: string | null }
          | { __typename: 'ImageSwatchData', thumbnail: string | null, value: string | null }
          | { __typename: 'TextSwatchData', value: string | null }
         | null } | null> | null } | null> | null, items: Array<
      | { uid: string, sku: string | null, name: string | null, url_key: string | null, listing_attributes: Array<{ code: string, label: string, value: string } | null>, small_image: { url: string | null, label: string | null } | null, price_range: { minimum_price: { regular_price: { value: number | null }, final_price: { value: number | null } }, maximum_price: { final_price: { value: number | null } } | null } }
      | { uid: string, sku: string | null, name: string | null, url_key: string | null, configurable_options: Array<{ attribute_code: string | null, label: string | null, position: number | null, values: Array<{ uid: string | null, label: string | null, swatch_data:
              | { __typename: 'ColorSwatchData', value: string | null }
              | { __typename: 'ImageSwatchData', thumbnail: string | null, value: string | null }
              | { __typename: 'TextSwatchData', value: string | null }
             | null } | null> | null } | null> | null, listing_attributes: Array<{ code: string, label: string, value: string } | null>, small_image: { url: string | null, label: string | null } | null, price_range: { minimum_price: { regular_price: { value: number | null }, final_price: { value: number | null } }, maximum_price: { final_price: { value: number | null } } | null } }
      | { uid: string, sku: string | null, name: string | null, url_key: string | null, listing_attributes: Array<{ code: string, label: string, value: string } | null>, small_image: { url: string | null, label: string | null } | null, price_range: { minimum_price: { regular_price: { value: number | null }, final_price: { value: number | null } }, maximum_price: { final_price: { value: number | null } } | null } }
      | { uid: string, sku: string | null, name: string | null, url_key: string | null, listing_attributes: Array<{ code: string, label: string, value: string } | null>, small_image: { url: string | null, label: string | null } | null, price_range: { minimum_price: { regular_price: { value: number | null }, final_price: { value: number | null } }, maximum_price: { final_price: { value: number | null } } | null } }
      | { uid: string, sku: string | null, name: string | null, url_key: string | null, listing_attributes: Array<{ code: string, label: string, value: string } | null>, small_image: { url: string | null, label: string | null } | null, price_range: { minimum_price: { regular_price: { value: number | null }, final_price: { value: number | null } }, maximum_price: { final_price: { value: number | null } } | null } }
      | { uid: string, sku: string | null, name: string | null, url_key: string | null, listing_attributes: Array<{ code: string, label: string, value: string } | null>, small_image: { url: string | null, label: string | null } | null, price_range: { minimum_price: { regular_price: { value: number | null }, final_price: { value: number | null } }, maximum_price: { final_price: { value: number | null } } | null } }
     | null> | null } | null };

export type SearchSuggestionsQueryVariables = Exact<{
  search: string;
  skus: Array<string> | string;
  productCount: number;
  categoryCount: number;
}>;


export type SearchSuggestionsQuery = { products: { items: Array<
      | { uid: string, sku: string | null, name: string | null, url_key: string | null, small_image: { url: string | null, label: string | null } | null }
      | { uid: string, sku: string | null, name: string | null, url_key: string | null, small_image: { url: string | null, label: string | null } | null }
      | { uid: string, sku: string | null, name: string | null, url_key: string | null, small_image: { url: string | null, label: string | null } | null }
      | { uid: string, sku: string | null, name: string | null, url_key: string | null, small_image: { url: string | null, label: string | null } | null }
      | { uid: string, sku: string | null, name: string | null, url_key: string | null, small_image: { url: string | null, label: string | null } | null }
      | { uid: string, sku: string | null, name: string | null, url_key: string | null, small_image: { url: string | null, label: string | null } | null }
     | null> | null } | null, skuMatch: { items: Array<
      | { uid: string, sku: string | null, name: string | null, url_key: string | null, small_image: { url: string | null, label: string | null } | null }
      | { uid: string, sku: string | null, name: string | null, url_key: string | null, small_image: { url: string | null, label: string | null } | null }
      | { uid: string, sku: string | null, name: string | null, url_key: string | null, small_image: { url: string | null, label: string | null } | null }
      | { uid: string, sku: string | null, name: string | null, url_key: string | null, small_image: { url: string | null, label: string | null } | null }
      | { uid: string, sku: string | null, name: string | null, url_key: string | null, small_image: { url: string | null, label: string | null } | null }
      | { uid: string, sku: string | null, name: string | null, url_key: string | null, small_image: { url: string | null, label: string | null } | null }
     | null> | null } | null, categories: { items: Array<{ uid: string, name: string | null, url_path: string | null, breadcrumbs: Array<{ category_name: string | null } | null> | null } | null> | null } | null };

export type StorefrontUrlsQueryVariables = Exact<{
  type: StorefrontUrlTypeEnum;
  after: number;
  size: number;
}>;


export type StorefrontUrlsQuery = { storefrontUrls: { last_id: number | null, has_more: boolean, items: Array<{ id: number, relative_url: string, updated_at: string | null, is_home: boolean } | null> } };

export type StorefrontUrlIdsQueryVariables = Exact<{
  type: StorefrontUrlTypeEnum;
  after: number;
  size: number;
}>;


export type StorefrontUrlIdsQuery = { storefrontUrls: { last_id: number | null, has_more: boolean, items: Array<{ id: number } | null> } };

export type StoreConfigQueryVariables = Exact<{ [key: string]: never; }>;


export type StoreConfigQuery = { storeConfig: { locale: string | null, base_currency_code: string | null, default_display_currency_code: string | null, logo_alt: string | null, store_name: string | null, default_title: string | null, default_description: string | null, title_prefix: string | null, title_suffix: string | null, cms_home_page: string | null } | null };

export type AddressFormQueryVariables = Exact<{ [key: string]: never; }>;


export type AddressFormQuery = { storeConfig: { default_country: string | null, locale: string | null } | null, countries: Array<{ id: string | null, full_name_locale: string | null, available_regions: Array<{ id: number | null, code: string | null, name: string | null } | null> | null } | null> | null, customAttributeMetadataV2: { items: Array<
      | { code: string }
      | { code: string }
      | { multiline_count: number | null, code: string }
     | null> } };

export type WishlistItemsFieldsFragment = { items_v2: { items: Array<
      | { id: string, product:
          | { __typename: 'BundleProduct', stock_status: ProductStockStatus | null, only_x_left_in_stock: number | null, uid: string, sku: string | null, name: string | null, url_key: string | null, options: Array<
              | { required: boolean | null }
              | { required: boolean | null }
              | { required: boolean | null }
              | { required: boolean | null }
              | { required: boolean | null }
              | { required: boolean | null }
              | { required: boolean | null }
              | { required: boolean | null }
             | null> | null, listing_attributes: Array<{ code: string, label: string, value: string } | null>, small_image: { url: string | null, label: string | null } | null, price_range: { minimum_price: { regular_price: { value: number | null }, final_price: { value: number | null } }, maximum_price: { final_price: { value: number | null } } | null } }
          | { __typename: 'ConfigurableProduct', stock_status: ProductStockStatus | null, only_x_left_in_stock: number | null, uid: string, sku: string | null, name: string | null, url_key: string | null, options: Array<
              | { required: boolean | null }
              | { required: boolean | null }
              | { required: boolean | null }
              | { required: boolean | null }
              | { required: boolean | null }
              | { required: boolean | null }
              | { required: boolean | null }
              | { required: boolean | null }
             | null> | null, configurable_options: Array<{ attribute_code: string | null, label: string | null, position: number | null, values: Array<{ uid: string | null, label: string | null, swatch_data:
                  | { __typename: 'ColorSwatchData', value: string | null }
                  | { __typename: 'ImageSwatchData', thumbnail: string | null, value: string | null }
                  | { __typename: 'TextSwatchData', value: string | null }
                 | null } | null> | null } | null> | null, listing_attributes: Array<{ code: string, label: string, value: string } | null>, small_image: { url: string | null, label: string | null } | null, price_range: { minimum_price: { regular_price: { value: number | null }, final_price: { value: number | null } }, maximum_price: { final_price: { value: number | null } } | null } }
          | { __typename: 'DownloadableProduct', stock_status: ProductStockStatus | null, only_x_left_in_stock: number | null, uid: string, sku: string | null, name: string | null, url_key: string | null, options: Array<
              | { required: boolean | null }
              | { required: boolean | null }
              | { required: boolean | null }
              | { required: boolean | null }
              | { required: boolean | null }
              | { required: boolean | null }
              | { required: boolean | null }
              | { required: boolean | null }
             | null> | null, listing_attributes: Array<{ code: string, label: string, value: string } | null>, small_image: { url: string | null, label: string | null } | null, price_range: { minimum_price: { regular_price: { value: number | null }, final_price: { value: number | null } }, maximum_price: { final_price: { value: number | null } } | null } }
          | { __typename: 'GroupedProduct', stock_status: ProductStockStatus | null, only_x_left_in_stock: number | null, uid: string, sku: string | null, name: string | null, url_key: string | null, listing_attributes: Array<{ code: string, label: string, value: string } | null>, small_image: { url: string | null, label: string | null } | null, price_range: { minimum_price: { regular_price: { value: number | null }, final_price: { value: number | null } }, maximum_price: { final_price: { value: number | null } } | null } }
          | { __typename: 'SimpleProduct', stock_status: ProductStockStatus | null, only_x_left_in_stock: number | null, uid: string, sku: string | null, name: string | null, url_key: string | null, options: Array<
              | { required: boolean | null }
              | { required: boolean | null }
              | { required: boolean | null }
              | { required: boolean | null }
              | { required: boolean | null }
              | { required: boolean | null }
              | { required: boolean | null }
              | { required: boolean | null }
             | null> | null, listing_attributes: Array<{ code: string, label: string, value: string } | null>, small_image: { url: string | null, label: string | null } | null, price_range: { minimum_price: { regular_price: { value: number | null }, final_price: { value: number | null } }, maximum_price: { final_price: { value: number | null } } | null } }
          | { __typename: 'VirtualProduct', stock_status: ProductStockStatus | null, only_x_left_in_stock: number | null, uid: string, sku: string | null, name: string | null, url_key: string | null, options: Array<
              | { required: boolean | null }
              | { required: boolean | null }
              | { required: boolean | null }
              | { required: boolean | null }
              | { required: boolean | null }
              | { required: boolean | null }
              | { required: boolean | null }
              | { required: boolean | null }
             | null> | null, listing_attributes: Array<{ code: string, label: string, value: string } | null>, small_image: { url: string | null, label: string | null } | null, price_range: { minimum_price: { regular_price: { value: number | null }, final_price: { value: number | null } }, maximum_price: { final_price: { value: number | null } } | null } }
         | null }
      | { id: string, product:
          | { __typename: 'BundleProduct', stock_status: ProductStockStatus | null, only_x_left_in_stock: number | null, uid: string, sku: string | null, name: string | null, url_key: string | null, options: Array<
              | { required: boolean | null }
              | { required: boolean | null }
              | { required: boolean | null }
              | { required: boolean | null }
              | { required: boolean | null }
              | { required: boolean | null }
              | { required: boolean | null }
              | { required: boolean | null }
             | null> | null, listing_attributes: Array<{ code: string, label: string, value: string } | null>, small_image: { url: string | null, label: string | null } | null, price_range: { minimum_price: { regular_price: { value: number | null }, final_price: { value: number | null } }, maximum_price: { final_price: { value: number | null } } | null } }
          | { __typename: 'ConfigurableProduct', stock_status: ProductStockStatus | null, only_x_left_in_stock: number | null, uid: string, sku: string | null, name: string | null, url_key: string | null, options: Array<
              | { required: boolean | null }
              | { required: boolean | null }
              | { required: boolean | null }
              | { required: boolean | null }
              | { required: boolean | null }
              | { required: boolean | null }
              | { required: boolean | null }
              | { required: boolean | null }
             | null> | null, configurable_options: Array<{ attribute_code: string | null, label: string | null, position: number | null, values: Array<{ uid: string | null, label: string | null, swatch_data:
                  | { __typename: 'ColorSwatchData', value: string | null }
                  | { __typename: 'ImageSwatchData', thumbnail: string | null, value: string | null }
                  | { __typename: 'TextSwatchData', value: string | null }
                 | null } | null> | null } | null> | null, listing_attributes: Array<{ code: string, label: string, value: string } | null>, small_image: { url: string | null, label: string | null } | null, price_range: { minimum_price: { regular_price: { value: number | null }, final_price: { value: number | null } }, maximum_price: { final_price: { value: number | null } } | null } }
          | { __typename: 'DownloadableProduct', stock_status: ProductStockStatus | null, only_x_left_in_stock: number | null, uid: string, sku: string | null, name: string | null, url_key: string | null, options: Array<
              | { required: boolean | null }
              | { required: boolean | null }
              | { required: boolean | null }
              | { required: boolean | null }
              | { required: boolean | null }
              | { required: boolean | null }
              | { required: boolean | null }
              | { required: boolean | null }
             | null> | null, listing_attributes: Array<{ code: string, label: string, value: string } | null>, small_image: { url: string | null, label: string | null } | null, price_range: { minimum_price: { regular_price: { value: number | null }, final_price: { value: number | null } }, maximum_price: { final_price: { value: number | null } } | null } }
          | { __typename: 'GroupedProduct', stock_status: ProductStockStatus | null, only_x_left_in_stock: number | null, uid: string, sku: string | null, name: string | null, url_key: string | null, listing_attributes: Array<{ code: string, label: string, value: string } | null>, small_image: { url: string | null, label: string | null } | null, price_range: { minimum_price: { regular_price: { value: number | null }, final_price: { value: number | null } }, maximum_price: { final_price: { value: number | null } } | null } }
          | { __typename: 'SimpleProduct', stock_status: ProductStockStatus | null, only_x_left_in_stock: number | null, uid: string, sku: string | null, name: string | null, url_key: string | null, options: Array<
              | { required: boolean | null }
              | { required: boolean | null }
              | { required: boolean | null }
              | { required: boolean | null }
              | { required: boolean | null }
              | { required: boolean | null }
              | { required: boolean | null }
              | { required: boolean | null }
             | null> | null, listing_attributes: Array<{ code: string, label: string, value: string } | null>, small_image: { url: string | null, label: string | null } | null, price_range: { minimum_price: { regular_price: { value: number | null }, final_price: { value: number | null } }, maximum_price: { final_price: { value: number | null } } | null } }
          | { __typename: 'VirtualProduct', stock_status: ProductStockStatus | null, only_x_left_in_stock: number | null, uid: string, sku: string | null, name: string | null, url_key: string | null, options: Array<
              | { required: boolean | null }
              | { required: boolean | null }
              | { required: boolean | null }
              | { required: boolean | null }
              | { required: boolean | null }
              | { required: boolean | null }
              | { required: boolean | null }
              | { required: boolean | null }
             | null> | null, listing_attributes: Array<{ code: string, label: string, value: string } | null>, small_image: { url: string | null, label: string | null } | null, price_range: { minimum_price: { regular_price: { value: number | null }, final_price: { value: number | null } }, maximum_price: { final_price: { value: number | null } } | null } }
         | null }
      | { id: string, product:
          | { __typename: 'BundleProduct', stock_status: ProductStockStatus | null, only_x_left_in_stock: number | null, uid: string, sku: string | null, name: string | null, url_key: string | null, options: Array<
              | { required: boolean | null }
              | { required: boolean | null }
              | { required: boolean | null }
              | { required: boolean | null }
              | { required: boolean | null }
              | { required: boolean | null }
              | { required: boolean | null }
              | { required: boolean | null }
             | null> | null, listing_attributes: Array<{ code: string, label: string, value: string } | null>, small_image: { url: string | null, label: string | null } | null, price_range: { minimum_price: { regular_price: { value: number | null }, final_price: { value: number | null } }, maximum_price: { final_price: { value: number | null } } | null } }
          | { __typename: 'ConfigurableProduct', stock_status: ProductStockStatus | null, only_x_left_in_stock: number | null, uid: string, sku: string | null, name: string | null, url_key: string | null, options: Array<
              | { required: boolean | null }
              | { required: boolean | null }
              | { required: boolean | null }
              | { required: boolean | null }
              | { required: boolean | null }
              | { required: boolean | null }
              | { required: boolean | null }
              | { required: boolean | null }
             | null> | null, configurable_options: Array<{ attribute_code: string | null, label: string | null, position: number | null, values: Array<{ uid: string | null, label: string | null, swatch_data:
                  | { __typename: 'ColorSwatchData', value: string | null }
                  | { __typename: 'ImageSwatchData', thumbnail: string | null, value: string | null }
                  | { __typename: 'TextSwatchData', value: string | null }
                 | null } | null> | null } | null> | null, listing_attributes: Array<{ code: string, label: string, value: string } | null>, small_image: { url: string | null, label: string | null } | null, price_range: { minimum_price: { regular_price: { value: number | null }, final_price: { value: number | null } }, maximum_price: { final_price: { value: number | null } } | null } }
          | { __typename: 'DownloadableProduct', stock_status: ProductStockStatus | null, only_x_left_in_stock: number | null, uid: string, sku: string | null, name: string | null, url_key: string | null, options: Array<
              | { required: boolean | null }
              | { required: boolean | null }
              | { required: boolean | null }
              | { required: boolean | null }
              | { required: boolean | null }
              | { required: boolean | null }
              | { required: boolean | null }
              | { required: boolean | null }
             | null> | null, listing_attributes: Array<{ code: string, label: string, value: string } | null>, small_image: { url: string | null, label: string | null } | null, price_range: { minimum_price: { regular_price: { value: number | null }, final_price: { value: number | null } }, maximum_price: { final_price: { value: number | null } } | null } }
          | { __typename: 'GroupedProduct', stock_status: ProductStockStatus | null, only_x_left_in_stock: number | null, uid: string, sku: string | null, name: string | null, url_key: string | null, listing_attributes: Array<{ code: string, label: string, value: string } | null>, small_image: { url: string | null, label: string | null } | null, price_range: { minimum_price: { regular_price: { value: number | null }, final_price: { value: number | null } }, maximum_price: { final_price: { value: number | null } } | null } }
          | { __typename: 'SimpleProduct', stock_status: ProductStockStatus | null, only_x_left_in_stock: number | null, uid: string, sku: string | null, name: string | null, url_key: string | null, options: Array<
              | { required: boolean | null }
              | { required: boolean | null }
              | { required: boolean | null }
              | { required: boolean | null }
              | { required: boolean | null }
              | { required: boolean | null }
              | { required: boolean | null }
              | { required: boolean | null }
             | null> | null, listing_attributes: Array<{ code: string, label: string, value: string } | null>, small_image: { url: string | null, label: string | null } | null, price_range: { minimum_price: { regular_price: { value: number | null }, final_price: { value: number | null } }, maximum_price: { final_price: { value: number | null } } | null } }
          | { __typename: 'VirtualProduct', stock_status: ProductStockStatus | null, only_x_left_in_stock: number | null, uid: string, sku: string | null, name: string | null, url_key: string | null, options: Array<
              | { required: boolean | null }
              | { required: boolean | null }
              | { required: boolean | null }
              | { required: boolean | null }
              | { required: boolean | null }
              | { required: boolean | null }
              | { required: boolean | null }
              | { required: boolean | null }
             | null> | null, listing_attributes: Array<{ code: string, label: string, value: string } | null>, small_image: { url: string | null, label: string | null } | null, price_range: { minimum_price: { regular_price: { value: number | null }, final_price: { value: number | null } }, maximum_price: { final_price: { value: number | null } } | null } }
         | null }
      | { id: string, product:
          | { __typename: 'BundleProduct', stock_status: ProductStockStatus | null, only_x_left_in_stock: number | null, uid: string, sku: string | null, name: string | null, url_key: string | null, options: Array<
              | { required: boolean | null }
              | { required: boolean | null }
              | { required: boolean | null }
              | { required: boolean | null }
              | { required: boolean | null }
              | { required: boolean | null }
              | { required: boolean | null }
              | { required: boolean | null }
             | null> | null, listing_attributes: Array<{ code: string, label: string, value: string } | null>, small_image: { url: string | null, label: string | null } | null, price_range: { minimum_price: { regular_price: { value: number | null }, final_price: { value: number | null } }, maximum_price: { final_price: { value: number | null } } | null } }
          | { __typename: 'ConfigurableProduct', stock_status: ProductStockStatus | null, only_x_left_in_stock: number | null, uid: string, sku: string | null, name: string | null, url_key: string | null, options: Array<
              | { required: boolean | null }
              | { required: boolean | null }
              | { required: boolean | null }
              | { required: boolean | null }
              | { required: boolean | null }
              | { required: boolean | null }
              | { required: boolean | null }
              | { required: boolean | null }
             | null> | null, configurable_options: Array<{ attribute_code: string | null, label: string | null, position: number | null, values: Array<{ uid: string | null, label: string | null, swatch_data:
                  | { __typename: 'ColorSwatchData', value: string | null }
                  | { __typename: 'ImageSwatchData', thumbnail: string | null, value: string | null }
                  | { __typename: 'TextSwatchData', value: string | null }
                 | null } | null> | null } | null> | null, listing_attributes: Array<{ code: string, label: string, value: string } | null>, small_image: { url: string | null, label: string | null } | null, price_range: { minimum_price: { regular_price: { value: number | null }, final_price: { value: number | null } }, maximum_price: { final_price: { value: number | null } } | null } }
          | { __typename: 'DownloadableProduct', stock_status: ProductStockStatus | null, only_x_left_in_stock: number | null, uid: string, sku: string | null, name: string | null, url_key: string | null, options: Array<
              | { required: boolean | null }
              | { required: boolean | null }
              | { required: boolean | null }
              | { required: boolean | null }
              | { required: boolean | null }
              | { required: boolean | null }
              | { required: boolean | null }
              | { required: boolean | null }
             | null> | null, listing_attributes: Array<{ code: string, label: string, value: string } | null>, small_image: { url: string | null, label: string | null } | null, price_range: { minimum_price: { regular_price: { value: number | null }, final_price: { value: number | null } }, maximum_price: { final_price: { value: number | null } } | null } }
          | { __typename: 'GroupedProduct', stock_status: ProductStockStatus | null, only_x_left_in_stock: number | null, uid: string, sku: string | null, name: string | null, url_key: string | null, listing_attributes: Array<{ code: string, label: string, value: string } | null>, small_image: { url: string | null, label: string | null } | null, price_range: { minimum_price: { regular_price: { value: number | null }, final_price: { value: number | null } }, maximum_price: { final_price: { value: number | null } } | null } }
          | { __typename: 'SimpleProduct', stock_status: ProductStockStatus | null, only_x_left_in_stock: number | null, uid: string, sku: string | null, name: string | null, url_key: string | null, options: Array<
              | { required: boolean | null }
              | { required: boolean | null }
              | { required: boolean | null }
              | { required: boolean | null }
              | { required: boolean | null }
              | { required: boolean | null }
              | { required: boolean | null }
              | { required: boolean | null }
             | null> | null, listing_attributes: Array<{ code: string, label: string, value: string } | null>, small_image: { url: string | null, label: string | null } | null, price_range: { minimum_price: { regular_price: { value: number | null }, final_price: { value: number | null } }, maximum_price: { final_price: { value: number | null } } | null } }
          | { __typename: 'VirtualProduct', stock_status: ProductStockStatus | null, only_x_left_in_stock: number | null, uid: string, sku: string | null, name: string | null, url_key: string | null, options: Array<
              | { required: boolean | null }
              | { required: boolean | null }
              | { required: boolean | null }
              | { required: boolean | null }
              | { required: boolean | null }
              | { required: boolean | null }
              | { required: boolean | null }
              | { required: boolean | null }
             | null> | null, listing_attributes: Array<{ code: string, label: string, value: string } | null>, small_image: { url: string | null, label: string | null } | null, price_range: { minimum_price: { regular_price: { value: number | null }, final_price: { value: number | null } }, maximum_price: { final_price: { value: number | null } } | null } }
         | null }
      | { id: string, product:
          | { __typename: 'BundleProduct', stock_status: ProductStockStatus | null, only_x_left_in_stock: number | null, uid: string, sku: string | null, name: string | null, url_key: string | null, options: Array<
              | { required: boolean | null }
              | { required: boolean | null }
              | { required: boolean | null }
              | { required: boolean | null }
              | { required: boolean | null }
              | { required: boolean | null }
              | { required: boolean | null }
              | { required: boolean | null }
             | null> | null, listing_attributes: Array<{ code: string, label: string, value: string } | null>, small_image: { url: string | null, label: string | null } | null, price_range: { minimum_price: { regular_price: { value: number | null }, final_price: { value: number | null } }, maximum_price: { final_price: { value: number | null } } | null } }
          | { __typename: 'ConfigurableProduct', stock_status: ProductStockStatus | null, only_x_left_in_stock: number | null, uid: string, sku: string | null, name: string | null, url_key: string | null, options: Array<
              | { required: boolean | null }
              | { required: boolean | null }
              | { required: boolean | null }
              | { required: boolean | null }
              | { required: boolean | null }
              | { required: boolean | null }
              | { required: boolean | null }
              | { required: boolean | null }
             | null> | null, configurable_options: Array<{ attribute_code: string | null, label: string | null, position: number | null, values: Array<{ uid: string | null, label: string | null, swatch_data:
                  | { __typename: 'ColorSwatchData', value: string | null }
                  | { __typename: 'ImageSwatchData', thumbnail: string | null, value: string | null }
                  | { __typename: 'TextSwatchData', value: string | null }
                 | null } | null> | null } | null> | null, listing_attributes: Array<{ code: string, label: string, value: string } | null>, small_image: { url: string | null, label: string | null } | null, price_range: { minimum_price: { regular_price: { value: number | null }, final_price: { value: number | null } }, maximum_price: { final_price: { value: number | null } } | null } }
          | { __typename: 'DownloadableProduct', stock_status: ProductStockStatus | null, only_x_left_in_stock: number | null, uid: string, sku: string | null, name: string | null, url_key: string | null, options: Array<
              | { required: boolean | null }
              | { required: boolean | null }
              | { required: boolean | null }
              | { required: boolean | null }
              | { required: boolean | null }
              | { required: boolean | null }
              | { required: boolean | null }
              | { required: boolean | null }
             | null> | null, listing_attributes: Array<{ code: string, label: string, value: string } | null>, small_image: { url: string | null, label: string | null } | null, price_range: { minimum_price: { regular_price: { value: number | null }, final_price: { value: number | null } }, maximum_price: { final_price: { value: number | null } } | null } }
          | { __typename: 'GroupedProduct', stock_status: ProductStockStatus | null, only_x_left_in_stock: number | null, uid: string, sku: string | null, name: string | null, url_key: string | null, listing_attributes: Array<{ code: string, label: string, value: string } | null>, small_image: { url: string | null, label: string | null } | null, price_range: { minimum_price: { regular_price: { value: number | null }, final_price: { value: number | null } }, maximum_price: { final_price: { value: number | null } } | null } }
          | { __typename: 'SimpleProduct', stock_status: ProductStockStatus | null, only_x_left_in_stock: number | null, uid: string, sku: string | null, name: string | null, url_key: string | null, options: Array<
              | { required: boolean | null }
              | { required: boolean | null }
              | { required: boolean | null }
              | { required: boolean | null }
              | { required: boolean | null }
              | { required: boolean | null }
              | { required: boolean | null }
              | { required: boolean | null }
             | null> | null, listing_attributes: Array<{ code: string, label: string, value: string } | null>, small_image: { url: string | null, label: string | null } | null, price_range: { minimum_price: { regular_price: { value: number | null }, final_price: { value: number | null } }, maximum_price: { final_price: { value: number | null } } | null } }
          | { __typename: 'VirtualProduct', stock_status: ProductStockStatus | null, only_x_left_in_stock: number | null, uid: string, sku: string | null, name: string | null, url_key: string | null, options: Array<
              | { required: boolean | null }
              | { required: boolean | null }
              | { required: boolean | null }
              | { required: boolean | null }
              | { required: boolean | null }
              | { required: boolean | null }
              | { required: boolean | null }
              | { required: boolean | null }
             | null> | null, listing_attributes: Array<{ code: string, label: string, value: string } | null>, small_image: { url: string | null, label: string | null } | null, price_range: { minimum_price: { regular_price: { value: number | null }, final_price: { value: number | null } }, maximum_price: { final_price: { value: number | null } } | null } }
         | null }
      | { id: string, product:
          | { __typename: 'BundleProduct', stock_status: ProductStockStatus | null, only_x_left_in_stock: number | null, uid: string, sku: string | null, name: string | null, url_key: string | null, options: Array<
              | { required: boolean | null }
              | { required: boolean | null }
              | { required: boolean | null }
              | { required: boolean | null }
              | { required: boolean | null }
              | { required: boolean | null }
              | { required: boolean | null }
              | { required: boolean | null }
             | null> | null, listing_attributes: Array<{ code: string, label: string, value: string } | null>, small_image: { url: string | null, label: string | null } | null, price_range: { minimum_price: { regular_price: { value: number | null }, final_price: { value: number | null } }, maximum_price: { final_price: { value: number | null } } | null } }
          | { __typename: 'ConfigurableProduct', stock_status: ProductStockStatus | null, only_x_left_in_stock: number | null, uid: string, sku: string | null, name: string | null, url_key: string | null, options: Array<
              | { required: boolean | null }
              | { required: boolean | null }
              | { required: boolean | null }
              | { required: boolean | null }
              | { required: boolean | null }
              | { required: boolean | null }
              | { required: boolean | null }
              | { required: boolean | null }
             | null> | null, configurable_options: Array<{ attribute_code: string | null, label: string | null, position: number | null, values: Array<{ uid: string | null, label: string | null, swatch_data:
                  | { __typename: 'ColorSwatchData', value: string | null }
                  | { __typename: 'ImageSwatchData', thumbnail: string | null, value: string | null }
                  | { __typename: 'TextSwatchData', value: string | null }
                 | null } | null> | null } | null> | null, listing_attributes: Array<{ code: string, label: string, value: string } | null>, small_image: { url: string | null, label: string | null } | null, price_range: { minimum_price: { regular_price: { value: number | null }, final_price: { value: number | null } }, maximum_price: { final_price: { value: number | null } } | null } }
          | { __typename: 'DownloadableProduct', stock_status: ProductStockStatus | null, only_x_left_in_stock: number | null, uid: string, sku: string | null, name: string | null, url_key: string | null, options: Array<
              | { required: boolean | null }
              | { required: boolean | null }
              | { required: boolean | null }
              | { required: boolean | null }
              | { required: boolean | null }
              | { required: boolean | null }
              | { required: boolean | null }
              | { required: boolean | null }
             | null> | null, listing_attributes: Array<{ code: string, label: string, value: string } | null>, small_image: { url: string | null, label: string | null } | null, price_range: { minimum_price: { regular_price: { value: number | null }, final_price: { value: number | null } }, maximum_price: { final_price: { value: number | null } } | null } }
          | { __typename: 'GroupedProduct', stock_status: ProductStockStatus | null, only_x_left_in_stock: number | null, uid: string, sku: string | null, name: string | null, url_key: string | null, listing_attributes: Array<{ code: string, label: string, value: string } | null>, small_image: { url: string | null, label: string | null } | null, price_range: { minimum_price: { regular_price: { value: number | null }, final_price: { value: number | null } }, maximum_price: { final_price: { value: number | null } } | null } }
          | { __typename: 'SimpleProduct', stock_status: ProductStockStatus | null, only_x_left_in_stock: number | null, uid: string, sku: string | null, name: string | null, url_key: string | null, options: Array<
              | { required: boolean | null }
              | { required: boolean | null }
              | { required: boolean | null }
              | { required: boolean | null }
              | { required: boolean | null }
              | { required: boolean | null }
              | { required: boolean | null }
              | { required: boolean | null }
             | null> | null, listing_attributes: Array<{ code: string, label: string, value: string } | null>, small_image: { url: string | null, label: string | null } | null, price_range: { minimum_price: { regular_price: { value: number | null }, final_price: { value: number | null } }, maximum_price: { final_price: { value: number | null } } | null } }
          | { __typename: 'VirtualProduct', stock_status: ProductStockStatus | null, only_x_left_in_stock: number | null, uid: string, sku: string | null, name: string | null, url_key: string | null, options: Array<
              | { required: boolean | null }
              | { required: boolean | null }
              | { required: boolean | null }
              | { required: boolean | null }
              | { required: boolean | null }
              | { required: boolean | null }
              | { required: boolean | null }
              | { required: boolean | null }
             | null> | null, listing_attributes: Array<{ code: string, label: string, value: string } | null>, small_image: { url: string | null, label: string | null } | null, price_range: { minimum_price: { regular_price: { value: number | null }, final_price: { value: number | null } }, maximum_price: { final_price: { value: number | null } } | null } }
         | null }
     | null> } | null };

export type CustomerWishlistQueryVariables = Exact<{
  pageSize: number;
}>;


export type CustomerWishlistQuery = { customer: { wishlists: Array<{ items_v2: { items: Array<
          | { id: string, product:
              | { __typename: 'BundleProduct', stock_status: ProductStockStatus | null, only_x_left_in_stock: number | null, uid: string, sku: string | null, name: string | null, url_key: string | null, options: Array<
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                 | null> | null, listing_attributes: Array<{ code: string, label: string, value: string } | null>, small_image: { url: string | null, label: string | null } | null, price_range: { minimum_price: { regular_price: { value: number | null }, final_price: { value: number | null } }, maximum_price: { final_price: { value: number | null } } | null } }
              | { __typename: 'ConfigurableProduct', stock_status: ProductStockStatus | null, only_x_left_in_stock: number | null, uid: string, sku: string | null, name: string | null, url_key: string | null, options: Array<
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                 | null> | null, configurable_options: Array<{ attribute_code: string | null, label: string | null, position: number | null, values: Array<{ uid: string | null, label: string | null, swatch_data:
                      | { __typename: 'ColorSwatchData', value: string | null }
                      | { __typename: 'ImageSwatchData', thumbnail: string | null, value: string | null }
                      | { __typename: 'TextSwatchData', value: string | null }
                     | null } | null> | null } | null> | null, listing_attributes: Array<{ code: string, label: string, value: string } | null>, small_image: { url: string | null, label: string | null } | null, price_range: { minimum_price: { regular_price: { value: number | null }, final_price: { value: number | null } }, maximum_price: { final_price: { value: number | null } } | null } }
              | { __typename: 'DownloadableProduct', stock_status: ProductStockStatus | null, only_x_left_in_stock: number | null, uid: string, sku: string | null, name: string | null, url_key: string | null, options: Array<
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                 | null> | null, listing_attributes: Array<{ code: string, label: string, value: string } | null>, small_image: { url: string | null, label: string | null } | null, price_range: { minimum_price: { regular_price: { value: number | null }, final_price: { value: number | null } }, maximum_price: { final_price: { value: number | null } } | null } }
              | { __typename: 'GroupedProduct', stock_status: ProductStockStatus | null, only_x_left_in_stock: number | null, uid: string, sku: string | null, name: string | null, url_key: string | null, listing_attributes: Array<{ code: string, label: string, value: string } | null>, small_image: { url: string | null, label: string | null } | null, price_range: { minimum_price: { regular_price: { value: number | null }, final_price: { value: number | null } }, maximum_price: { final_price: { value: number | null } } | null } }
              | { __typename: 'SimpleProduct', stock_status: ProductStockStatus | null, only_x_left_in_stock: number | null, uid: string, sku: string | null, name: string | null, url_key: string | null, options: Array<
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                 | null> | null, listing_attributes: Array<{ code: string, label: string, value: string } | null>, small_image: { url: string | null, label: string | null } | null, price_range: { minimum_price: { regular_price: { value: number | null }, final_price: { value: number | null } }, maximum_price: { final_price: { value: number | null } } | null } }
              | { __typename: 'VirtualProduct', stock_status: ProductStockStatus | null, only_x_left_in_stock: number | null, uid: string, sku: string | null, name: string | null, url_key: string | null, options: Array<
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                 | null> | null, listing_attributes: Array<{ code: string, label: string, value: string } | null>, small_image: { url: string | null, label: string | null } | null, price_range: { minimum_price: { regular_price: { value: number | null }, final_price: { value: number | null } }, maximum_price: { final_price: { value: number | null } } | null } }
             | null }
          | { id: string, product:
              | { __typename: 'BundleProduct', stock_status: ProductStockStatus | null, only_x_left_in_stock: number | null, uid: string, sku: string | null, name: string | null, url_key: string | null, options: Array<
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                 | null> | null, listing_attributes: Array<{ code: string, label: string, value: string } | null>, small_image: { url: string | null, label: string | null } | null, price_range: { minimum_price: { regular_price: { value: number | null }, final_price: { value: number | null } }, maximum_price: { final_price: { value: number | null } } | null } }
              | { __typename: 'ConfigurableProduct', stock_status: ProductStockStatus | null, only_x_left_in_stock: number | null, uid: string, sku: string | null, name: string | null, url_key: string | null, options: Array<
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                 | null> | null, configurable_options: Array<{ attribute_code: string | null, label: string | null, position: number | null, values: Array<{ uid: string | null, label: string | null, swatch_data:
                      | { __typename: 'ColorSwatchData', value: string | null }
                      | { __typename: 'ImageSwatchData', thumbnail: string | null, value: string | null }
                      | { __typename: 'TextSwatchData', value: string | null }
                     | null } | null> | null } | null> | null, listing_attributes: Array<{ code: string, label: string, value: string } | null>, small_image: { url: string | null, label: string | null } | null, price_range: { minimum_price: { regular_price: { value: number | null }, final_price: { value: number | null } }, maximum_price: { final_price: { value: number | null } } | null } }
              | { __typename: 'DownloadableProduct', stock_status: ProductStockStatus | null, only_x_left_in_stock: number | null, uid: string, sku: string | null, name: string | null, url_key: string | null, options: Array<
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                 | null> | null, listing_attributes: Array<{ code: string, label: string, value: string } | null>, small_image: { url: string | null, label: string | null } | null, price_range: { minimum_price: { regular_price: { value: number | null }, final_price: { value: number | null } }, maximum_price: { final_price: { value: number | null } } | null } }
              | { __typename: 'GroupedProduct', stock_status: ProductStockStatus | null, only_x_left_in_stock: number | null, uid: string, sku: string | null, name: string | null, url_key: string | null, listing_attributes: Array<{ code: string, label: string, value: string } | null>, small_image: { url: string | null, label: string | null } | null, price_range: { minimum_price: { regular_price: { value: number | null }, final_price: { value: number | null } }, maximum_price: { final_price: { value: number | null } } | null } }
              | { __typename: 'SimpleProduct', stock_status: ProductStockStatus | null, only_x_left_in_stock: number | null, uid: string, sku: string | null, name: string | null, url_key: string | null, options: Array<
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                 | null> | null, listing_attributes: Array<{ code: string, label: string, value: string } | null>, small_image: { url: string | null, label: string | null } | null, price_range: { minimum_price: { regular_price: { value: number | null }, final_price: { value: number | null } }, maximum_price: { final_price: { value: number | null } } | null } }
              | { __typename: 'VirtualProduct', stock_status: ProductStockStatus | null, only_x_left_in_stock: number | null, uid: string, sku: string | null, name: string | null, url_key: string | null, options: Array<
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                 | null> | null, listing_attributes: Array<{ code: string, label: string, value: string } | null>, small_image: { url: string | null, label: string | null } | null, price_range: { minimum_price: { regular_price: { value: number | null }, final_price: { value: number | null } }, maximum_price: { final_price: { value: number | null } } | null } }
             | null }
          | { id: string, product:
              | { __typename: 'BundleProduct', stock_status: ProductStockStatus | null, only_x_left_in_stock: number | null, uid: string, sku: string | null, name: string | null, url_key: string | null, options: Array<
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                 | null> | null, listing_attributes: Array<{ code: string, label: string, value: string } | null>, small_image: { url: string | null, label: string | null } | null, price_range: { minimum_price: { regular_price: { value: number | null }, final_price: { value: number | null } }, maximum_price: { final_price: { value: number | null } } | null } }
              | { __typename: 'ConfigurableProduct', stock_status: ProductStockStatus | null, only_x_left_in_stock: number | null, uid: string, sku: string | null, name: string | null, url_key: string | null, options: Array<
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                 | null> | null, configurable_options: Array<{ attribute_code: string | null, label: string | null, position: number | null, values: Array<{ uid: string | null, label: string | null, swatch_data:
                      | { __typename: 'ColorSwatchData', value: string | null }
                      | { __typename: 'ImageSwatchData', thumbnail: string | null, value: string | null }
                      | { __typename: 'TextSwatchData', value: string | null }
                     | null } | null> | null } | null> | null, listing_attributes: Array<{ code: string, label: string, value: string } | null>, small_image: { url: string | null, label: string | null } | null, price_range: { minimum_price: { regular_price: { value: number | null }, final_price: { value: number | null } }, maximum_price: { final_price: { value: number | null } } | null } }
              | { __typename: 'DownloadableProduct', stock_status: ProductStockStatus | null, only_x_left_in_stock: number | null, uid: string, sku: string | null, name: string | null, url_key: string | null, options: Array<
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                 | null> | null, listing_attributes: Array<{ code: string, label: string, value: string } | null>, small_image: { url: string | null, label: string | null } | null, price_range: { minimum_price: { regular_price: { value: number | null }, final_price: { value: number | null } }, maximum_price: { final_price: { value: number | null } } | null } }
              | { __typename: 'GroupedProduct', stock_status: ProductStockStatus | null, only_x_left_in_stock: number | null, uid: string, sku: string | null, name: string | null, url_key: string | null, listing_attributes: Array<{ code: string, label: string, value: string } | null>, small_image: { url: string | null, label: string | null } | null, price_range: { minimum_price: { regular_price: { value: number | null }, final_price: { value: number | null } }, maximum_price: { final_price: { value: number | null } } | null } }
              | { __typename: 'SimpleProduct', stock_status: ProductStockStatus | null, only_x_left_in_stock: number | null, uid: string, sku: string | null, name: string | null, url_key: string | null, options: Array<
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                 | null> | null, listing_attributes: Array<{ code: string, label: string, value: string } | null>, small_image: { url: string | null, label: string | null } | null, price_range: { minimum_price: { regular_price: { value: number | null }, final_price: { value: number | null } }, maximum_price: { final_price: { value: number | null } } | null } }
              | { __typename: 'VirtualProduct', stock_status: ProductStockStatus | null, only_x_left_in_stock: number | null, uid: string, sku: string | null, name: string | null, url_key: string | null, options: Array<
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                 | null> | null, listing_attributes: Array<{ code: string, label: string, value: string } | null>, small_image: { url: string | null, label: string | null } | null, price_range: { minimum_price: { regular_price: { value: number | null }, final_price: { value: number | null } }, maximum_price: { final_price: { value: number | null } } | null } }
             | null }
          | { id: string, product:
              | { __typename: 'BundleProduct', stock_status: ProductStockStatus | null, only_x_left_in_stock: number | null, uid: string, sku: string | null, name: string | null, url_key: string | null, options: Array<
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                 | null> | null, listing_attributes: Array<{ code: string, label: string, value: string } | null>, small_image: { url: string | null, label: string | null } | null, price_range: { minimum_price: { regular_price: { value: number | null }, final_price: { value: number | null } }, maximum_price: { final_price: { value: number | null } } | null } }
              | { __typename: 'ConfigurableProduct', stock_status: ProductStockStatus | null, only_x_left_in_stock: number | null, uid: string, sku: string | null, name: string | null, url_key: string | null, options: Array<
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                 | null> | null, configurable_options: Array<{ attribute_code: string | null, label: string | null, position: number | null, values: Array<{ uid: string | null, label: string | null, swatch_data:
                      | { __typename: 'ColorSwatchData', value: string | null }
                      | { __typename: 'ImageSwatchData', thumbnail: string | null, value: string | null }
                      | { __typename: 'TextSwatchData', value: string | null }
                     | null } | null> | null } | null> | null, listing_attributes: Array<{ code: string, label: string, value: string } | null>, small_image: { url: string | null, label: string | null } | null, price_range: { minimum_price: { regular_price: { value: number | null }, final_price: { value: number | null } }, maximum_price: { final_price: { value: number | null } } | null } }
              | { __typename: 'DownloadableProduct', stock_status: ProductStockStatus | null, only_x_left_in_stock: number | null, uid: string, sku: string | null, name: string | null, url_key: string | null, options: Array<
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                 | null> | null, listing_attributes: Array<{ code: string, label: string, value: string } | null>, small_image: { url: string | null, label: string | null } | null, price_range: { minimum_price: { regular_price: { value: number | null }, final_price: { value: number | null } }, maximum_price: { final_price: { value: number | null } } | null } }
              | { __typename: 'GroupedProduct', stock_status: ProductStockStatus | null, only_x_left_in_stock: number | null, uid: string, sku: string | null, name: string | null, url_key: string | null, listing_attributes: Array<{ code: string, label: string, value: string } | null>, small_image: { url: string | null, label: string | null } | null, price_range: { minimum_price: { regular_price: { value: number | null }, final_price: { value: number | null } }, maximum_price: { final_price: { value: number | null } } | null } }
              | { __typename: 'SimpleProduct', stock_status: ProductStockStatus | null, only_x_left_in_stock: number | null, uid: string, sku: string | null, name: string | null, url_key: string | null, options: Array<
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                 | null> | null, listing_attributes: Array<{ code: string, label: string, value: string } | null>, small_image: { url: string | null, label: string | null } | null, price_range: { minimum_price: { regular_price: { value: number | null }, final_price: { value: number | null } }, maximum_price: { final_price: { value: number | null } } | null } }
              | { __typename: 'VirtualProduct', stock_status: ProductStockStatus | null, only_x_left_in_stock: number | null, uid: string, sku: string | null, name: string | null, url_key: string | null, options: Array<
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                 | null> | null, listing_attributes: Array<{ code: string, label: string, value: string } | null>, small_image: { url: string | null, label: string | null } | null, price_range: { minimum_price: { regular_price: { value: number | null }, final_price: { value: number | null } }, maximum_price: { final_price: { value: number | null } } | null } }
             | null }
          | { id: string, product:
              | { __typename: 'BundleProduct', stock_status: ProductStockStatus | null, only_x_left_in_stock: number | null, uid: string, sku: string | null, name: string | null, url_key: string | null, options: Array<
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                 | null> | null, listing_attributes: Array<{ code: string, label: string, value: string } | null>, small_image: { url: string | null, label: string | null } | null, price_range: { minimum_price: { regular_price: { value: number | null }, final_price: { value: number | null } }, maximum_price: { final_price: { value: number | null } } | null } }
              | { __typename: 'ConfigurableProduct', stock_status: ProductStockStatus | null, only_x_left_in_stock: number | null, uid: string, sku: string | null, name: string | null, url_key: string | null, options: Array<
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                 | null> | null, configurable_options: Array<{ attribute_code: string | null, label: string | null, position: number | null, values: Array<{ uid: string | null, label: string | null, swatch_data:
                      | { __typename: 'ColorSwatchData', value: string | null }
                      | { __typename: 'ImageSwatchData', thumbnail: string | null, value: string | null }
                      | { __typename: 'TextSwatchData', value: string | null }
                     | null } | null> | null } | null> | null, listing_attributes: Array<{ code: string, label: string, value: string } | null>, small_image: { url: string | null, label: string | null } | null, price_range: { minimum_price: { regular_price: { value: number | null }, final_price: { value: number | null } }, maximum_price: { final_price: { value: number | null } } | null } }
              | { __typename: 'DownloadableProduct', stock_status: ProductStockStatus | null, only_x_left_in_stock: number | null, uid: string, sku: string | null, name: string | null, url_key: string | null, options: Array<
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                 | null> | null, listing_attributes: Array<{ code: string, label: string, value: string } | null>, small_image: { url: string | null, label: string | null } | null, price_range: { minimum_price: { regular_price: { value: number | null }, final_price: { value: number | null } }, maximum_price: { final_price: { value: number | null } } | null } }
              | { __typename: 'GroupedProduct', stock_status: ProductStockStatus | null, only_x_left_in_stock: number | null, uid: string, sku: string | null, name: string | null, url_key: string | null, listing_attributes: Array<{ code: string, label: string, value: string } | null>, small_image: { url: string | null, label: string | null } | null, price_range: { minimum_price: { regular_price: { value: number | null }, final_price: { value: number | null } }, maximum_price: { final_price: { value: number | null } } | null } }
              | { __typename: 'SimpleProduct', stock_status: ProductStockStatus | null, only_x_left_in_stock: number | null, uid: string, sku: string | null, name: string | null, url_key: string | null, options: Array<
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                 | null> | null, listing_attributes: Array<{ code: string, label: string, value: string } | null>, small_image: { url: string | null, label: string | null } | null, price_range: { minimum_price: { regular_price: { value: number | null }, final_price: { value: number | null } }, maximum_price: { final_price: { value: number | null } } | null } }
              | { __typename: 'VirtualProduct', stock_status: ProductStockStatus | null, only_x_left_in_stock: number | null, uid: string, sku: string | null, name: string | null, url_key: string | null, options: Array<
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                 | null> | null, listing_attributes: Array<{ code: string, label: string, value: string } | null>, small_image: { url: string | null, label: string | null } | null, price_range: { minimum_price: { regular_price: { value: number | null }, final_price: { value: number | null } }, maximum_price: { final_price: { value: number | null } } | null } }
             | null }
          | { id: string, product:
              | { __typename: 'BundleProduct', stock_status: ProductStockStatus | null, only_x_left_in_stock: number | null, uid: string, sku: string | null, name: string | null, url_key: string | null, options: Array<
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                 | null> | null, listing_attributes: Array<{ code: string, label: string, value: string } | null>, small_image: { url: string | null, label: string | null } | null, price_range: { minimum_price: { regular_price: { value: number | null }, final_price: { value: number | null } }, maximum_price: { final_price: { value: number | null } } | null } }
              | { __typename: 'ConfigurableProduct', stock_status: ProductStockStatus | null, only_x_left_in_stock: number | null, uid: string, sku: string | null, name: string | null, url_key: string | null, options: Array<
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                 | null> | null, configurable_options: Array<{ attribute_code: string | null, label: string | null, position: number | null, values: Array<{ uid: string | null, label: string | null, swatch_data:
                      | { __typename: 'ColorSwatchData', value: string | null }
                      | { __typename: 'ImageSwatchData', thumbnail: string | null, value: string | null }
                      | { __typename: 'TextSwatchData', value: string | null }
                     | null } | null> | null } | null> | null, listing_attributes: Array<{ code: string, label: string, value: string } | null>, small_image: { url: string | null, label: string | null } | null, price_range: { minimum_price: { regular_price: { value: number | null }, final_price: { value: number | null } }, maximum_price: { final_price: { value: number | null } } | null } }
              | { __typename: 'DownloadableProduct', stock_status: ProductStockStatus | null, only_x_left_in_stock: number | null, uid: string, sku: string | null, name: string | null, url_key: string | null, options: Array<
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                 | null> | null, listing_attributes: Array<{ code: string, label: string, value: string } | null>, small_image: { url: string | null, label: string | null } | null, price_range: { minimum_price: { regular_price: { value: number | null }, final_price: { value: number | null } }, maximum_price: { final_price: { value: number | null } } | null } }
              | { __typename: 'GroupedProduct', stock_status: ProductStockStatus | null, only_x_left_in_stock: number | null, uid: string, sku: string | null, name: string | null, url_key: string | null, listing_attributes: Array<{ code: string, label: string, value: string } | null>, small_image: { url: string | null, label: string | null } | null, price_range: { minimum_price: { regular_price: { value: number | null }, final_price: { value: number | null } }, maximum_price: { final_price: { value: number | null } } | null } }
              | { __typename: 'SimpleProduct', stock_status: ProductStockStatus | null, only_x_left_in_stock: number | null, uid: string, sku: string | null, name: string | null, url_key: string | null, options: Array<
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                 | null> | null, listing_attributes: Array<{ code: string, label: string, value: string } | null>, small_image: { url: string | null, label: string | null } | null, price_range: { minimum_price: { regular_price: { value: number | null }, final_price: { value: number | null } }, maximum_price: { final_price: { value: number | null } } | null } }
              | { __typename: 'VirtualProduct', stock_status: ProductStockStatus | null, only_x_left_in_stock: number | null, uid: string, sku: string | null, name: string | null, url_key: string | null, options: Array<
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                 | null> | null, listing_attributes: Array<{ code: string, label: string, value: string } | null>, small_image: { url: string | null, label: string | null } | null, price_range: { minimum_price: { regular_price: { value: number | null }, final_price: { value: number | null } }, maximum_price: { final_price: { value: number | null } } | null } }
             | null }
         | null> } | null } | null> } | null };

export type AddProductsToWishlistMutationVariables = Exact<{
  wishlistId: string | number;
  items: Array<WishlistItemInput> | WishlistItemInput;
  pageSize: number;
}>;


export type AddProductsToWishlistMutation = { addProductsToWishlist: { wishlist: { items_v2: { items: Array<
          | { id: string, product:
              | { __typename: 'BundleProduct', stock_status: ProductStockStatus | null, only_x_left_in_stock: number | null, uid: string, sku: string | null, name: string | null, url_key: string | null, options: Array<
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                 | null> | null, listing_attributes: Array<{ code: string, label: string, value: string } | null>, small_image: { url: string | null, label: string | null } | null, price_range: { minimum_price: { regular_price: { value: number | null }, final_price: { value: number | null } }, maximum_price: { final_price: { value: number | null } } | null } }
              | { __typename: 'ConfigurableProduct', stock_status: ProductStockStatus | null, only_x_left_in_stock: number | null, uid: string, sku: string | null, name: string | null, url_key: string | null, options: Array<
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                 | null> | null, configurable_options: Array<{ attribute_code: string | null, label: string | null, position: number | null, values: Array<{ uid: string | null, label: string | null, swatch_data:
                      | { __typename: 'ColorSwatchData', value: string | null }
                      | { __typename: 'ImageSwatchData', thumbnail: string | null, value: string | null }
                      | { __typename: 'TextSwatchData', value: string | null }
                     | null } | null> | null } | null> | null, listing_attributes: Array<{ code: string, label: string, value: string } | null>, small_image: { url: string | null, label: string | null } | null, price_range: { minimum_price: { regular_price: { value: number | null }, final_price: { value: number | null } }, maximum_price: { final_price: { value: number | null } } | null } }
              | { __typename: 'DownloadableProduct', stock_status: ProductStockStatus | null, only_x_left_in_stock: number | null, uid: string, sku: string | null, name: string | null, url_key: string | null, options: Array<
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                 | null> | null, listing_attributes: Array<{ code: string, label: string, value: string } | null>, small_image: { url: string | null, label: string | null } | null, price_range: { minimum_price: { regular_price: { value: number | null }, final_price: { value: number | null } }, maximum_price: { final_price: { value: number | null } } | null } }
              | { __typename: 'GroupedProduct', stock_status: ProductStockStatus | null, only_x_left_in_stock: number | null, uid: string, sku: string | null, name: string | null, url_key: string | null, listing_attributes: Array<{ code: string, label: string, value: string } | null>, small_image: { url: string | null, label: string | null } | null, price_range: { minimum_price: { regular_price: { value: number | null }, final_price: { value: number | null } }, maximum_price: { final_price: { value: number | null } } | null } }
              | { __typename: 'SimpleProduct', stock_status: ProductStockStatus | null, only_x_left_in_stock: number | null, uid: string, sku: string | null, name: string | null, url_key: string | null, options: Array<
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                 | null> | null, listing_attributes: Array<{ code: string, label: string, value: string } | null>, small_image: { url: string | null, label: string | null } | null, price_range: { minimum_price: { regular_price: { value: number | null }, final_price: { value: number | null } }, maximum_price: { final_price: { value: number | null } } | null } }
              | { __typename: 'VirtualProduct', stock_status: ProductStockStatus | null, only_x_left_in_stock: number | null, uid: string, sku: string | null, name: string | null, url_key: string | null, options: Array<
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                 | null> | null, listing_attributes: Array<{ code: string, label: string, value: string } | null>, small_image: { url: string | null, label: string | null } | null, price_range: { minimum_price: { regular_price: { value: number | null }, final_price: { value: number | null } }, maximum_price: { final_price: { value: number | null } } | null } }
             | null }
          | { id: string, product:
              | { __typename: 'BundleProduct', stock_status: ProductStockStatus | null, only_x_left_in_stock: number | null, uid: string, sku: string | null, name: string | null, url_key: string | null, options: Array<
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                 | null> | null, listing_attributes: Array<{ code: string, label: string, value: string } | null>, small_image: { url: string | null, label: string | null } | null, price_range: { minimum_price: { regular_price: { value: number | null }, final_price: { value: number | null } }, maximum_price: { final_price: { value: number | null } } | null } }
              | { __typename: 'ConfigurableProduct', stock_status: ProductStockStatus | null, only_x_left_in_stock: number | null, uid: string, sku: string | null, name: string | null, url_key: string | null, options: Array<
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                 | null> | null, configurable_options: Array<{ attribute_code: string | null, label: string | null, position: number | null, values: Array<{ uid: string | null, label: string | null, swatch_data:
                      | { __typename: 'ColorSwatchData', value: string | null }
                      | { __typename: 'ImageSwatchData', thumbnail: string | null, value: string | null }
                      | { __typename: 'TextSwatchData', value: string | null }
                     | null } | null> | null } | null> | null, listing_attributes: Array<{ code: string, label: string, value: string } | null>, small_image: { url: string | null, label: string | null } | null, price_range: { minimum_price: { regular_price: { value: number | null }, final_price: { value: number | null } }, maximum_price: { final_price: { value: number | null } } | null } }
              | { __typename: 'DownloadableProduct', stock_status: ProductStockStatus | null, only_x_left_in_stock: number | null, uid: string, sku: string | null, name: string | null, url_key: string | null, options: Array<
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                 | null> | null, listing_attributes: Array<{ code: string, label: string, value: string } | null>, small_image: { url: string | null, label: string | null } | null, price_range: { minimum_price: { regular_price: { value: number | null }, final_price: { value: number | null } }, maximum_price: { final_price: { value: number | null } } | null } }
              | { __typename: 'GroupedProduct', stock_status: ProductStockStatus | null, only_x_left_in_stock: number | null, uid: string, sku: string | null, name: string | null, url_key: string | null, listing_attributes: Array<{ code: string, label: string, value: string } | null>, small_image: { url: string | null, label: string | null } | null, price_range: { minimum_price: { regular_price: { value: number | null }, final_price: { value: number | null } }, maximum_price: { final_price: { value: number | null } } | null } }
              | { __typename: 'SimpleProduct', stock_status: ProductStockStatus | null, only_x_left_in_stock: number | null, uid: string, sku: string | null, name: string | null, url_key: string | null, options: Array<
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                 | null> | null, listing_attributes: Array<{ code: string, label: string, value: string } | null>, small_image: { url: string | null, label: string | null } | null, price_range: { minimum_price: { regular_price: { value: number | null }, final_price: { value: number | null } }, maximum_price: { final_price: { value: number | null } } | null } }
              | { __typename: 'VirtualProduct', stock_status: ProductStockStatus | null, only_x_left_in_stock: number | null, uid: string, sku: string | null, name: string | null, url_key: string | null, options: Array<
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                 | null> | null, listing_attributes: Array<{ code: string, label: string, value: string } | null>, small_image: { url: string | null, label: string | null } | null, price_range: { minimum_price: { regular_price: { value: number | null }, final_price: { value: number | null } }, maximum_price: { final_price: { value: number | null } } | null } }
             | null }
          | { id: string, product:
              | { __typename: 'BundleProduct', stock_status: ProductStockStatus | null, only_x_left_in_stock: number | null, uid: string, sku: string | null, name: string | null, url_key: string | null, options: Array<
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                 | null> | null, listing_attributes: Array<{ code: string, label: string, value: string } | null>, small_image: { url: string | null, label: string | null } | null, price_range: { minimum_price: { regular_price: { value: number | null }, final_price: { value: number | null } }, maximum_price: { final_price: { value: number | null } } | null } }
              | { __typename: 'ConfigurableProduct', stock_status: ProductStockStatus | null, only_x_left_in_stock: number | null, uid: string, sku: string | null, name: string | null, url_key: string | null, options: Array<
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                 | null> | null, configurable_options: Array<{ attribute_code: string | null, label: string | null, position: number | null, values: Array<{ uid: string | null, label: string | null, swatch_data:
                      | { __typename: 'ColorSwatchData', value: string | null }
                      | { __typename: 'ImageSwatchData', thumbnail: string | null, value: string | null }
                      | { __typename: 'TextSwatchData', value: string | null }
                     | null } | null> | null } | null> | null, listing_attributes: Array<{ code: string, label: string, value: string } | null>, small_image: { url: string | null, label: string | null } | null, price_range: { minimum_price: { regular_price: { value: number | null }, final_price: { value: number | null } }, maximum_price: { final_price: { value: number | null } } | null } }
              | { __typename: 'DownloadableProduct', stock_status: ProductStockStatus | null, only_x_left_in_stock: number | null, uid: string, sku: string | null, name: string | null, url_key: string | null, options: Array<
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                 | null> | null, listing_attributes: Array<{ code: string, label: string, value: string } | null>, small_image: { url: string | null, label: string | null } | null, price_range: { minimum_price: { regular_price: { value: number | null }, final_price: { value: number | null } }, maximum_price: { final_price: { value: number | null } } | null } }
              | { __typename: 'GroupedProduct', stock_status: ProductStockStatus | null, only_x_left_in_stock: number | null, uid: string, sku: string | null, name: string | null, url_key: string | null, listing_attributes: Array<{ code: string, label: string, value: string } | null>, small_image: { url: string | null, label: string | null } | null, price_range: { minimum_price: { regular_price: { value: number | null }, final_price: { value: number | null } }, maximum_price: { final_price: { value: number | null } } | null } }
              | { __typename: 'SimpleProduct', stock_status: ProductStockStatus | null, only_x_left_in_stock: number | null, uid: string, sku: string | null, name: string | null, url_key: string | null, options: Array<
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                 | null> | null, listing_attributes: Array<{ code: string, label: string, value: string } | null>, small_image: { url: string | null, label: string | null } | null, price_range: { minimum_price: { regular_price: { value: number | null }, final_price: { value: number | null } }, maximum_price: { final_price: { value: number | null } } | null } }
              | { __typename: 'VirtualProduct', stock_status: ProductStockStatus | null, only_x_left_in_stock: number | null, uid: string, sku: string | null, name: string | null, url_key: string | null, options: Array<
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                 | null> | null, listing_attributes: Array<{ code: string, label: string, value: string } | null>, small_image: { url: string | null, label: string | null } | null, price_range: { minimum_price: { regular_price: { value: number | null }, final_price: { value: number | null } }, maximum_price: { final_price: { value: number | null } } | null } }
             | null }
          | { id: string, product:
              | { __typename: 'BundleProduct', stock_status: ProductStockStatus | null, only_x_left_in_stock: number | null, uid: string, sku: string | null, name: string | null, url_key: string | null, options: Array<
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                 | null> | null, listing_attributes: Array<{ code: string, label: string, value: string } | null>, small_image: { url: string | null, label: string | null } | null, price_range: { minimum_price: { regular_price: { value: number | null }, final_price: { value: number | null } }, maximum_price: { final_price: { value: number | null } } | null } }
              | { __typename: 'ConfigurableProduct', stock_status: ProductStockStatus | null, only_x_left_in_stock: number | null, uid: string, sku: string | null, name: string | null, url_key: string | null, options: Array<
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                 | null> | null, configurable_options: Array<{ attribute_code: string | null, label: string | null, position: number | null, values: Array<{ uid: string | null, label: string | null, swatch_data:
                      | { __typename: 'ColorSwatchData', value: string | null }
                      | { __typename: 'ImageSwatchData', thumbnail: string | null, value: string | null }
                      | { __typename: 'TextSwatchData', value: string | null }
                     | null } | null> | null } | null> | null, listing_attributes: Array<{ code: string, label: string, value: string } | null>, small_image: { url: string | null, label: string | null } | null, price_range: { minimum_price: { regular_price: { value: number | null }, final_price: { value: number | null } }, maximum_price: { final_price: { value: number | null } } | null } }
              | { __typename: 'DownloadableProduct', stock_status: ProductStockStatus | null, only_x_left_in_stock: number | null, uid: string, sku: string | null, name: string | null, url_key: string | null, options: Array<
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                 | null> | null, listing_attributes: Array<{ code: string, label: string, value: string } | null>, small_image: { url: string | null, label: string | null } | null, price_range: { minimum_price: { regular_price: { value: number | null }, final_price: { value: number | null } }, maximum_price: { final_price: { value: number | null } } | null } }
              | { __typename: 'GroupedProduct', stock_status: ProductStockStatus | null, only_x_left_in_stock: number | null, uid: string, sku: string | null, name: string | null, url_key: string | null, listing_attributes: Array<{ code: string, label: string, value: string } | null>, small_image: { url: string | null, label: string | null } | null, price_range: { minimum_price: { regular_price: { value: number | null }, final_price: { value: number | null } }, maximum_price: { final_price: { value: number | null } } | null } }
              | { __typename: 'SimpleProduct', stock_status: ProductStockStatus | null, only_x_left_in_stock: number | null, uid: string, sku: string | null, name: string | null, url_key: string | null, options: Array<
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                 | null> | null, listing_attributes: Array<{ code: string, label: string, value: string } | null>, small_image: { url: string | null, label: string | null } | null, price_range: { minimum_price: { regular_price: { value: number | null }, final_price: { value: number | null } }, maximum_price: { final_price: { value: number | null } } | null } }
              | { __typename: 'VirtualProduct', stock_status: ProductStockStatus | null, only_x_left_in_stock: number | null, uid: string, sku: string | null, name: string | null, url_key: string | null, options: Array<
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                 | null> | null, listing_attributes: Array<{ code: string, label: string, value: string } | null>, small_image: { url: string | null, label: string | null } | null, price_range: { minimum_price: { regular_price: { value: number | null }, final_price: { value: number | null } }, maximum_price: { final_price: { value: number | null } } | null } }
             | null }
          | { id: string, product:
              | { __typename: 'BundleProduct', stock_status: ProductStockStatus | null, only_x_left_in_stock: number | null, uid: string, sku: string | null, name: string | null, url_key: string | null, options: Array<
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                 | null> | null, listing_attributes: Array<{ code: string, label: string, value: string } | null>, small_image: { url: string | null, label: string | null } | null, price_range: { minimum_price: { regular_price: { value: number | null }, final_price: { value: number | null } }, maximum_price: { final_price: { value: number | null } } | null } }
              | { __typename: 'ConfigurableProduct', stock_status: ProductStockStatus | null, only_x_left_in_stock: number | null, uid: string, sku: string | null, name: string | null, url_key: string | null, options: Array<
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                 | null> | null, configurable_options: Array<{ attribute_code: string | null, label: string | null, position: number | null, values: Array<{ uid: string | null, label: string | null, swatch_data:
                      | { __typename: 'ColorSwatchData', value: string | null }
                      | { __typename: 'ImageSwatchData', thumbnail: string | null, value: string | null }
                      | { __typename: 'TextSwatchData', value: string | null }
                     | null } | null> | null } | null> | null, listing_attributes: Array<{ code: string, label: string, value: string } | null>, small_image: { url: string | null, label: string | null } | null, price_range: { minimum_price: { regular_price: { value: number | null }, final_price: { value: number | null } }, maximum_price: { final_price: { value: number | null } } | null } }
              | { __typename: 'DownloadableProduct', stock_status: ProductStockStatus | null, only_x_left_in_stock: number | null, uid: string, sku: string | null, name: string | null, url_key: string | null, options: Array<
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                 | null> | null, listing_attributes: Array<{ code: string, label: string, value: string } | null>, small_image: { url: string | null, label: string | null } | null, price_range: { minimum_price: { regular_price: { value: number | null }, final_price: { value: number | null } }, maximum_price: { final_price: { value: number | null } } | null } }
              | { __typename: 'GroupedProduct', stock_status: ProductStockStatus | null, only_x_left_in_stock: number | null, uid: string, sku: string | null, name: string | null, url_key: string | null, listing_attributes: Array<{ code: string, label: string, value: string } | null>, small_image: { url: string | null, label: string | null } | null, price_range: { minimum_price: { regular_price: { value: number | null }, final_price: { value: number | null } }, maximum_price: { final_price: { value: number | null } } | null } }
              | { __typename: 'SimpleProduct', stock_status: ProductStockStatus | null, only_x_left_in_stock: number | null, uid: string, sku: string | null, name: string | null, url_key: string | null, options: Array<
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                 | null> | null, listing_attributes: Array<{ code: string, label: string, value: string } | null>, small_image: { url: string | null, label: string | null } | null, price_range: { minimum_price: { regular_price: { value: number | null }, final_price: { value: number | null } }, maximum_price: { final_price: { value: number | null } } | null } }
              | { __typename: 'VirtualProduct', stock_status: ProductStockStatus | null, only_x_left_in_stock: number | null, uid: string, sku: string | null, name: string | null, url_key: string | null, options: Array<
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                 | null> | null, listing_attributes: Array<{ code: string, label: string, value: string } | null>, small_image: { url: string | null, label: string | null } | null, price_range: { minimum_price: { regular_price: { value: number | null }, final_price: { value: number | null } }, maximum_price: { final_price: { value: number | null } } | null } }
             | null }
          | { id: string, product:
              | { __typename: 'BundleProduct', stock_status: ProductStockStatus | null, only_x_left_in_stock: number | null, uid: string, sku: string | null, name: string | null, url_key: string | null, options: Array<
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                 | null> | null, listing_attributes: Array<{ code: string, label: string, value: string } | null>, small_image: { url: string | null, label: string | null } | null, price_range: { minimum_price: { regular_price: { value: number | null }, final_price: { value: number | null } }, maximum_price: { final_price: { value: number | null } } | null } }
              | { __typename: 'ConfigurableProduct', stock_status: ProductStockStatus | null, only_x_left_in_stock: number | null, uid: string, sku: string | null, name: string | null, url_key: string | null, options: Array<
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                 | null> | null, configurable_options: Array<{ attribute_code: string | null, label: string | null, position: number | null, values: Array<{ uid: string | null, label: string | null, swatch_data:
                      | { __typename: 'ColorSwatchData', value: string | null }
                      | { __typename: 'ImageSwatchData', thumbnail: string | null, value: string | null }
                      | { __typename: 'TextSwatchData', value: string | null }
                     | null } | null> | null } | null> | null, listing_attributes: Array<{ code: string, label: string, value: string } | null>, small_image: { url: string | null, label: string | null } | null, price_range: { minimum_price: { regular_price: { value: number | null }, final_price: { value: number | null } }, maximum_price: { final_price: { value: number | null } } | null } }
              | { __typename: 'DownloadableProduct', stock_status: ProductStockStatus | null, only_x_left_in_stock: number | null, uid: string, sku: string | null, name: string | null, url_key: string | null, options: Array<
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                 | null> | null, listing_attributes: Array<{ code: string, label: string, value: string } | null>, small_image: { url: string | null, label: string | null } | null, price_range: { minimum_price: { regular_price: { value: number | null }, final_price: { value: number | null } }, maximum_price: { final_price: { value: number | null } } | null } }
              | { __typename: 'GroupedProduct', stock_status: ProductStockStatus | null, only_x_left_in_stock: number | null, uid: string, sku: string | null, name: string | null, url_key: string | null, listing_attributes: Array<{ code: string, label: string, value: string } | null>, small_image: { url: string | null, label: string | null } | null, price_range: { minimum_price: { regular_price: { value: number | null }, final_price: { value: number | null } }, maximum_price: { final_price: { value: number | null } } | null } }
              | { __typename: 'SimpleProduct', stock_status: ProductStockStatus | null, only_x_left_in_stock: number | null, uid: string, sku: string | null, name: string | null, url_key: string | null, options: Array<
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                 | null> | null, listing_attributes: Array<{ code: string, label: string, value: string } | null>, small_image: { url: string | null, label: string | null } | null, price_range: { minimum_price: { regular_price: { value: number | null }, final_price: { value: number | null } }, maximum_price: { final_price: { value: number | null } } | null } }
              | { __typename: 'VirtualProduct', stock_status: ProductStockStatus | null, only_x_left_in_stock: number | null, uid: string, sku: string | null, name: string | null, url_key: string | null, options: Array<
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                 | null> | null, listing_attributes: Array<{ code: string, label: string, value: string } | null>, small_image: { url: string | null, label: string | null } | null, price_range: { minimum_price: { regular_price: { value: number | null }, final_price: { value: number | null } }, maximum_price: { final_price: { value: number | null } } | null } }
             | null }
         | null> } | null }, user_errors: Array<{ code: WishListUserInputErrorType, message: string } | null> } | null };

export type RemoveProductsFromWishlistMutationVariables = Exact<{
  wishlistId: string | number;
  ids: Array<string | number> | string | number;
  pageSize: number;
}>;


export type RemoveProductsFromWishlistMutation = { removeProductsFromWishlist: { wishlist: { items_v2: { items: Array<
          | { id: string, product:
              | { __typename: 'BundleProduct', stock_status: ProductStockStatus | null, only_x_left_in_stock: number | null, uid: string, sku: string | null, name: string | null, url_key: string | null, options: Array<
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                 | null> | null, listing_attributes: Array<{ code: string, label: string, value: string } | null>, small_image: { url: string | null, label: string | null } | null, price_range: { minimum_price: { regular_price: { value: number | null }, final_price: { value: number | null } }, maximum_price: { final_price: { value: number | null } } | null } }
              | { __typename: 'ConfigurableProduct', stock_status: ProductStockStatus | null, only_x_left_in_stock: number | null, uid: string, sku: string | null, name: string | null, url_key: string | null, options: Array<
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                 | null> | null, configurable_options: Array<{ attribute_code: string | null, label: string | null, position: number | null, values: Array<{ uid: string | null, label: string | null, swatch_data:
                      | { __typename: 'ColorSwatchData', value: string | null }
                      | { __typename: 'ImageSwatchData', thumbnail: string | null, value: string | null }
                      | { __typename: 'TextSwatchData', value: string | null }
                     | null } | null> | null } | null> | null, listing_attributes: Array<{ code: string, label: string, value: string } | null>, small_image: { url: string | null, label: string | null } | null, price_range: { minimum_price: { regular_price: { value: number | null }, final_price: { value: number | null } }, maximum_price: { final_price: { value: number | null } } | null } }
              | { __typename: 'DownloadableProduct', stock_status: ProductStockStatus | null, only_x_left_in_stock: number | null, uid: string, sku: string | null, name: string | null, url_key: string | null, options: Array<
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                 | null> | null, listing_attributes: Array<{ code: string, label: string, value: string } | null>, small_image: { url: string | null, label: string | null } | null, price_range: { minimum_price: { regular_price: { value: number | null }, final_price: { value: number | null } }, maximum_price: { final_price: { value: number | null } } | null } }
              | { __typename: 'GroupedProduct', stock_status: ProductStockStatus | null, only_x_left_in_stock: number | null, uid: string, sku: string | null, name: string | null, url_key: string | null, listing_attributes: Array<{ code: string, label: string, value: string } | null>, small_image: { url: string | null, label: string | null } | null, price_range: { minimum_price: { regular_price: { value: number | null }, final_price: { value: number | null } }, maximum_price: { final_price: { value: number | null } } | null } }
              | { __typename: 'SimpleProduct', stock_status: ProductStockStatus | null, only_x_left_in_stock: number | null, uid: string, sku: string | null, name: string | null, url_key: string | null, options: Array<
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                 | null> | null, listing_attributes: Array<{ code: string, label: string, value: string } | null>, small_image: { url: string | null, label: string | null } | null, price_range: { minimum_price: { regular_price: { value: number | null }, final_price: { value: number | null } }, maximum_price: { final_price: { value: number | null } } | null } }
              | { __typename: 'VirtualProduct', stock_status: ProductStockStatus | null, only_x_left_in_stock: number | null, uid: string, sku: string | null, name: string | null, url_key: string | null, options: Array<
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                 | null> | null, listing_attributes: Array<{ code: string, label: string, value: string } | null>, small_image: { url: string | null, label: string | null } | null, price_range: { minimum_price: { regular_price: { value: number | null }, final_price: { value: number | null } }, maximum_price: { final_price: { value: number | null } } | null } }
             | null }
          | { id: string, product:
              | { __typename: 'BundleProduct', stock_status: ProductStockStatus | null, only_x_left_in_stock: number | null, uid: string, sku: string | null, name: string | null, url_key: string | null, options: Array<
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                 | null> | null, listing_attributes: Array<{ code: string, label: string, value: string } | null>, small_image: { url: string | null, label: string | null } | null, price_range: { minimum_price: { regular_price: { value: number | null }, final_price: { value: number | null } }, maximum_price: { final_price: { value: number | null } } | null } }
              | { __typename: 'ConfigurableProduct', stock_status: ProductStockStatus | null, only_x_left_in_stock: number | null, uid: string, sku: string | null, name: string | null, url_key: string | null, options: Array<
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                 | null> | null, configurable_options: Array<{ attribute_code: string | null, label: string | null, position: number | null, values: Array<{ uid: string | null, label: string | null, swatch_data:
                      | { __typename: 'ColorSwatchData', value: string | null }
                      | { __typename: 'ImageSwatchData', thumbnail: string | null, value: string | null }
                      | { __typename: 'TextSwatchData', value: string | null }
                     | null } | null> | null } | null> | null, listing_attributes: Array<{ code: string, label: string, value: string } | null>, small_image: { url: string | null, label: string | null } | null, price_range: { minimum_price: { regular_price: { value: number | null }, final_price: { value: number | null } }, maximum_price: { final_price: { value: number | null } } | null } }
              | { __typename: 'DownloadableProduct', stock_status: ProductStockStatus | null, only_x_left_in_stock: number | null, uid: string, sku: string | null, name: string | null, url_key: string | null, options: Array<
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                 | null> | null, listing_attributes: Array<{ code: string, label: string, value: string } | null>, small_image: { url: string | null, label: string | null } | null, price_range: { minimum_price: { regular_price: { value: number | null }, final_price: { value: number | null } }, maximum_price: { final_price: { value: number | null } } | null } }
              | { __typename: 'GroupedProduct', stock_status: ProductStockStatus | null, only_x_left_in_stock: number | null, uid: string, sku: string | null, name: string | null, url_key: string | null, listing_attributes: Array<{ code: string, label: string, value: string } | null>, small_image: { url: string | null, label: string | null } | null, price_range: { minimum_price: { regular_price: { value: number | null }, final_price: { value: number | null } }, maximum_price: { final_price: { value: number | null } } | null } }
              | { __typename: 'SimpleProduct', stock_status: ProductStockStatus | null, only_x_left_in_stock: number | null, uid: string, sku: string | null, name: string | null, url_key: string | null, options: Array<
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                 | null> | null, listing_attributes: Array<{ code: string, label: string, value: string } | null>, small_image: { url: string | null, label: string | null } | null, price_range: { minimum_price: { regular_price: { value: number | null }, final_price: { value: number | null } }, maximum_price: { final_price: { value: number | null } } | null } }
              | { __typename: 'VirtualProduct', stock_status: ProductStockStatus | null, only_x_left_in_stock: number | null, uid: string, sku: string | null, name: string | null, url_key: string | null, options: Array<
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                 | null> | null, listing_attributes: Array<{ code: string, label: string, value: string } | null>, small_image: { url: string | null, label: string | null } | null, price_range: { minimum_price: { regular_price: { value: number | null }, final_price: { value: number | null } }, maximum_price: { final_price: { value: number | null } } | null } }
             | null }
          | { id: string, product:
              | { __typename: 'BundleProduct', stock_status: ProductStockStatus | null, only_x_left_in_stock: number | null, uid: string, sku: string | null, name: string | null, url_key: string | null, options: Array<
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                 | null> | null, listing_attributes: Array<{ code: string, label: string, value: string } | null>, small_image: { url: string | null, label: string | null } | null, price_range: { minimum_price: { regular_price: { value: number | null }, final_price: { value: number | null } }, maximum_price: { final_price: { value: number | null } } | null } }
              | { __typename: 'ConfigurableProduct', stock_status: ProductStockStatus | null, only_x_left_in_stock: number | null, uid: string, sku: string | null, name: string | null, url_key: string | null, options: Array<
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                 | null> | null, configurable_options: Array<{ attribute_code: string | null, label: string | null, position: number | null, values: Array<{ uid: string | null, label: string | null, swatch_data:
                      | { __typename: 'ColorSwatchData', value: string | null }
                      | { __typename: 'ImageSwatchData', thumbnail: string | null, value: string | null }
                      | { __typename: 'TextSwatchData', value: string | null }
                     | null } | null> | null } | null> | null, listing_attributes: Array<{ code: string, label: string, value: string } | null>, small_image: { url: string | null, label: string | null } | null, price_range: { minimum_price: { regular_price: { value: number | null }, final_price: { value: number | null } }, maximum_price: { final_price: { value: number | null } } | null } }
              | { __typename: 'DownloadableProduct', stock_status: ProductStockStatus | null, only_x_left_in_stock: number | null, uid: string, sku: string | null, name: string | null, url_key: string | null, options: Array<
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                 | null> | null, listing_attributes: Array<{ code: string, label: string, value: string } | null>, small_image: { url: string | null, label: string | null } | null, price_range: { minimum_price: { regular_price: { value: number | null }, final_price: { value: number | null } }, maximum_price: { final_price: { value: number | null } } | null } }
              | { __typename: 'GroupedProduct', stock_status: ProductStockStatus | null, only_x_left_in_stock: number | null, uid: string, sku: string | null, name: string | null, url_key: string | null, listing_attributes: Array<{ code: string, label: string, value: string } | null>, small_image: { url: string | null, label: string | null } | null, price_range: { minimum_price: { regular_price: { value: number | null }, final_price: { value: number | null } }, maximum_price: { final_price: { value: number | null } } | null } }
              | { __typename: 'SimpleProduct', stock_status: ProductStockStatus | null, only_x_left_in_stock: number | null, uid: string, sku: string | null, name: string | null, url_key: string | null, options: Array<
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                 | null> | null, listing_attributes: Array<{ code: string, label: string, value: string } | null>, small_image: { url: string | null, label: string | null } | null, price_range: { minimum_price: { regular_price: { value: number | null }, final_price: { value: number | null } }, maximum_price: { final_price: { value: number | null } } | null } }
              | { __typename: 'VirtualProduct', stock_status: ProductStockStatus | null, only_x_left_in_stock: number | null, uid: string, sku: string | null, name: string | null, url_key: string | null, options: Array<
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                 | null> | null, listing_attributes: Array<{ code: string, label: string, value: string } | null>, small_image: { url: string | null, label: string | null } | null, price_range: { minimum_price: { regular_price: { value: number | null }, final_price: { value: number | null } }, maximum_price: { final_price: { value: number | null } } | null } }
             | null }
          | { id: string, product:
              | { __typename: 'BundleProduct', stock_status: ProductStockStatus | null, only_x_left_in_stock: number | null, uid: string, sku: string | null, name: string | null, url_key: string | null, options: Array<
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                 | null> | null, listing_attributes: Array<{ code: string, label: string, value: string } | null>, small_image: { url: string | null, label: string | null } | null, price_range: { minimum_price: { regular_price: { value: number | null }, final_price: { value: number | null } }, maximum_price: { final_price: { value: number | null } } | null } }
              | { __typename: 'ConfigurableProduct', stock_status: ProductStockStatus | null, only_x_left_in_stock: number | null, uid: string, sku: string | null, name: string | null, url_key: string | null, options: Array<
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                 | null> | null, configurable_options: Array<{ attribute_code: string | null, label: string | null, position: number | null, values: Array<{ uid: string | null, label: string | null, swatch_data:
                      | { __typename: 'ColorSwatchData', value: string | null }
                      | { __typename: 'ImageSwatchData', thumbnail: string | null, value: string | null }
                      | { __typename: 'TextSwatchData', value: string | null }
                     | null } | null> | null } | null> | null, listing_attributes: Array<{ code: string, label: string, value: string } | null>, small_image: { url: string | null, label: string | null } | null, price_range: { minimum_price: { regular_price: { value: number | null }, final_price: { value: number | null } }, maximum_price: { final_price: { value: number | null } } | null } }
              | { __typename: 'DownloadableProduct', stock_status: ProductStockStatus | null, only_x_left_in_stock: number | null, uid: string, sku: string | null, name: string | null, url_key: string | null, options: Array<
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                 | null> | null, listing_attributes: Array<{ code: string, label: string, value: string } | null>, small_image: { url: string | null, label: string | null } | null, price_range: { minimum_price: { regular_price: { value: number | null }, final_price: { value: number | null } }, maximum_price: { final_price: { value: number | null } } | null } }
              | { __typename: 'GroupedProduct', stock_status: ProductStockStatus | null, only_x_left_in_stock: number | null, uid: string, sku: string | null, name: string | null, url_key: string | null, listing_attributes: Array<{ code: string, label: string, value: string } | null>, small_image: { url: string | null, label: string | null } | null, price_range: { minimum_price: { regular_price: { value: number | null }, final_price: { value: number | null } }, maximum_price: { final_price: { value: number | null } } | null } }
              | { __typename: 'SimpleProduct', stock_status: ProductStockStatus | null, only_x_left_in_stock: number | null, uid: string, sku: string | null, name: string | null, url_key: string | null, options: Array<
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                 | null> | null, listing_attributes: Array<{ code: string, label: string, value: string } | null>, small_image: { url: string | null, label: string | null } | null, price_range: { minimum_price: { regular_price: { value: number | null }, final_price: { value: number | null } }, maximum_price: { final_price: { value: number | null } } | null } }
              | { __typename: 'VirtualProduct', stock_status: ProductStockStatus | null, only_x_left_in_stock: number | null, uid: string, sku: string | null, name: string | null, url_key: string | null, options: Array<
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                 | null> | null, listing_attributes: Array<{ code: string, label: string, value: string } | null>, small_image: { url: string | null, label: string | null } | null, price_range: { minimum_price: { regular_price: { value: number | null }, final_price: { value: number | null } }, maximum_price: { final_price: { value: number | null } } | null } }
             | null }
          | { id: string, product:
              | { __typename: 'BundleProduct', stock_status: ProductStockStatus | null, only_x_left_in_stock: number | null, uid: string, sku: string | null, name: string | null, url_key: string | null, options: Array<
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                 | null> | null, listing_attributes: Array<{ code: string, label: string, value: string } | null>, small_image: { url: string | null, label: string | null } | null, price_range: { minimum_price: { regular_price: { value: number | null }, final_price: { value: number | null } }, maximum_price: { final_price: { value: number | null } } | null } }
              | { __typename: 'ConfigurableProduct', stock_status: ProductStockStatus | null, only_x_left_in_stock: number | null, uid: string, sku: string | null, name: string | null, url_key: string | null, options: Array<
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                 | null> | null, configurable_options: Array<{ attribute_code: string | null, label: string | null, position: number | null, values: Array<{ uid: string | null, label: string | null, swatch_data:
                      | { __typename: 'ColorSwatchData', value: string | null }
                      | { __typename: 'ImageSwatchData', thumbnail: string | null, value: string | null }
                      | { __typename: 'TextSwatchData', value: string | null }
                     | null } | null> | null } | null> | null, listing_attributes: Array<{ code: string, label: string, value: string } | null>, small_image: { url: string | null, label: string | null } | null, price_range: { minimum_price: { regular_price: { value: number | null }, final_price: { value: number | null } }, maximum_price: { final_price: { value: number | null } } | null } }
              | { __typename: 'DownloadableProduct', stock_status: ProductStockStatus | null, only_x_left_in_stock: number | null, uid: string, sku: string | null, name: string | null, url_key: string | null, options: Array<
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                 | null> | null, listing_attributes: Array<{ code: string, label: string, value: string } | null>, small_image: { url: string | null, label: string | null } | null, price_range: { minimum_price: { regular_price: { value: number | null }, final_price: { value: number | null } }, maximum_price: { final_price: { value: number | null } } | null } }
              | { __typename: 'GroupedProduct', stock_status: ProductStockStatus | null, only_x_left_in_stock: number | null, uid: string, sku: string | null, name: string | null, url_key: string | null, listing_attributes: Array<{ code: string, label: string, value: string } | null>, small_image: { url: string | null, label: string | null } | null, price_range: { minimum_price: { regular_price: { value: number | null }, final_price: { value: number | null } }, maximum_price: { final_price: { value: number | null } } | null } }
              | { __typename: 'SimpleProduct', stock_status: ProductStockStatus | null, only_x_left_in_stock: number | null, uid: string, sku: string | null, name: string | null, url_key: string | null, options: Array<
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                 | null> | null, listing_attributes: Array<{ code: string, label: string, value: string } | null>, small_image: { url: string | null, label: string | null } | null, price_range: { minimum_price: { regular_price: { value: number | null }, final_price: { value: number | null } }, maximum_price: { final_price: { value: number | null } } | null } }
              | { __typename: 'VirtualProduct', stock_status: ProductStockStatus | null, only_x_left_in_stock: number | null, uid: string, sku: string | null, name: string | null, url_key: string | null, options: Array<
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                 | null> | null, listing_attributes: Array<{ code: string, label: string, value: string } | null>, small_image: { url: string | null, label: string | null } | null, price_range: { minimum_price: { regular_price: { value: number | null }, final_price: { value: number | null } }, maximum_price: { final_price: { value: number | null } } | null } }
             | null }
          | { id: string, product:
              | { __typename: 'BundleProduct', stock_status: ProductStockStatus | null, only_x_left_in_stock: number | null, uid: string, sku: string | null, name: string | null, url_key: string | null, options: Array<
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                 | null> | null, listing_attributes: Array<{ code: string, label: string, value: string } | null>, small_image: { url: string | null, label: string | null } | null, price_range: { minimum_price: { regular_price: { value: number | null }, final_price: { value: number | null } }, maximum_price: { final_price: { value: number | null } } | null } }
              | { __typename: 'ConfigurableProduct', stock_status: ProductStockStatus | null, only_x_left_in_stock: number | null, uid: string, sku: string | null, name: string | null, url_key: string | null, options: Array<
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                 | null> | null, configurable_options: Array<{ attribute_code: string | null, label: string | null, position: number | null, values: Array<{ uid: string | null, label: string | null, swatch_data:
                      | { __typename: 'ColorSwatchData', value: string | null }
                      | { __typename: 'ImageSwatchData', thumbnail: string | null, value: string | null }
                      | { __typename: 'TextSwatchData', value: string | null }
                     | null } | null> | null } | null> | null, listing_attributes: Array<{ code: string, label: string, value: string } | null>, small_image: { url: string | null, label: string | null } | null, price_range: { minimum_price: { regular_price: { value: number | null }, final_price: { value: number | null } }, maximum_price: { final_price: { value: number | null } } | null } }
              | { __typename: 'DownloadableProduct', stock_status: ProductStockStatus | null, only_x_left_in_stock: number | null, uid: string, sku: string | null, name: string | null, url_key: string | null, options: Array<
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                 | null> | null, listing_attributes: Array<{ code: string, label: string, value: string } | null>, small_image: { url: string | null, label: string | null } | null, price_range: { minimum_price: { regular_price: { value: number | null }, final_price: { value: number | null } }, maximum_price: { final_price: { value: number | null } } | null } }
              | { __typename: 'GroupedProduct', stock_status: ProductStockStatus | null, only_x_left_in_stock: number | null, uid: string, sku: string | null, name: string | null, url_key: string | null, listing_attributes: Array<{ code: string, label: string, value: string } | null>, small_image: { url: string | null, label: string | null } | null, price_range: { minimum_price: { regular_price: { value: number | null }, final_price: { value: number | null } }, maximum_price: { final_price: { value: number | null } } | null } }
              | { __typename: 'SimpleProduct', stock_status: ProductStockStatus | null, only_x_left_in_stock: number | null, uid: string, sku: string | null, name: string | null, url_key: string | null, options: Array<
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                 | null> | null, listing_attributes: Array<{ code: string, label: string, value: string } | null>, small_image: { url: string | null, label: string | null } | null, price_range: { minimum_price: { regular_price: { value: number | null }, final_price: { value: number | null } }, maximum_price: { final_price: { value: number | null } } | null } }
              | { __typename: 'VirtualProduct', stock_status: ProductStockStatus | null, only_x_left_in_stock: number | null, uid: string, sku: string | null, name: string | null, url_key: string | null, options: Array<
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                  | { required: boolean | null }
                 | null> | null, listing_attributes: Array<{ code: string, label: string, value: string } | null>, small_image: { url: string | null, label: string | null } | null, price_range: { minimum_price: { regular_price: { value: number | null }, final_price: { value: number | null } }, maximum_price: { final_price: { value: number | null } } | null } }
             | null }
         | null> } | null }, user_errors: Array<{ code: WishListUserInputErrorType, message: string } | null> } | null };

export class TypedDocumentString<TResult, TVariables>
  extends String
  implements DocumentTypeDecoration<TResult, TVariables>
{
  __apiType?: NonNullable<DocumentTypeDecoration<TResult, TVariables>['__apiType']>;
  private value: string;
  public __meta__?: Record<string, any> | undefined;

  constructor(value: string, __meta__?: Record<string, any> | undefined) {
    super(value);
    this.value = value;
    this.__meta__ = __meta__;
  }

  override toString(): string & DocumentTypeDecoration<TResult, TVariables> {
    return this.value;
  }
}
export const CartFieldsFragmentDoc = new TypedDocumentString(`
    fragment CartFields on Cart {
  total_quantity
  applied_coupons {
    code
  }
  itemsV2(sort: { field: ITEM_ID, order: DESC }, pageSize: 100) {
    items {
      uid
      quantity
      errors {
        message
      }
      not_available_message
      product {
        sku
        name
        url_key
        small_image {
          url
          label
        }
      }
      prices {
        price_including_tax {
          value
        }
        row_total_including_tax {
          value
        }
      }
      ... on ConfigurableCartItem {
        configurable_options {
          option_label
          value_label
        }
        configured_variant {
          sku
          small_image {
            url
            label
          }
        }
        customizable_options {
          label
          values {
            label
            value
          }
        }
      }
      ... on BundleCartItem {
        bundle_options {
          label
          values {
            label
            quantity
          }
        }
        customizable_options {
          label
          values {
            label
            value
          }
        }
      }
      ... on DownloadableCartItem {
        links {
          title
        }
        customizable_options {
          label
          values {
            label
            value
          }
        }
      }
      ... on SimpleCartItem {
        customizable_options {
          label
          values {
            label
            value
          }
        }
      }
      ... on VirtualCartItem {
        customizable_options {
          label
          values {
            label
            value
          }
        }
      }
    }
  }
  prices {
    subtotal_including_tax {
      value
    }
    discounts {
      label
      amount {
        value
      }
    }
    grand_total {
      value
    }
  }
}
    `, {"fragmentName":"CartFields"}) as unknown as TypedDocumentString<CartFieldsFragment, unknown>;
export const ProductTileFragmentDoc = new TypedDocumentString(`
    fragment ProductTile on ProductInterface {
  uid
  sku
  name
  url_key
  listing_attributes {
    code
    label
    value
  }
  small_image {
    url
    label
  }
  price_range {
    minimum_price {
      regular_price {
        value
      }
      final_price {
        value
      }
    }
    maximum_price {
      final_price {
        value
      }
    }
  }
  ... on ConfigurableProduct {
    configurable_options {
      attribute_code
      label
      position
      values {
        uid
        label
        swatch_data {
          __typename
          value
          ... on ImageSwatchData {
            thumbnail
          }
        }
      }
    }
  }
}
    `, {"fragmentName":"ProductTile"}) as unknown as TypedDocumentString<ProductTileFragment, unknown>;
export const ProductListingFragmentDoc = new TypedDocumentString(`
    fragment ProductListing on Products {
  total_count
  page_info {
    current_page
    page_size
    total_pages
  }
  sort_fields {
    default
    options {
      label
      value
    }
  }
  aggregations(filter: { category: { includeDirectChildrenOnly: true } }) {
    attribute_code
    label
    options {
      label
      value
      count
      swatch_data {
        __typename
        value
        ... on ImageSwatchData {
          thumbnail
        }
      }
    }
  }
  items {
    ...ProductTile
  }
}
    fragment ProductTile on ProductInterface {
  uid
  sku
  name
  url_key
  listing_attributes {
    code
    label
    value
  }
  small_image {
    url
    label
  }
  price_range {
    minimum_price {
      regular_price {
        value
      }
      final_price {
        value
      }
    }
    maximum_price {
      final_price {
        value
      }
    }
  }
  ... on ConfigurableProduct {
    configurable_options {
      attribute_code
      label
      position
      values {
        uid
        label
        swatch_data {
          __typename
          value
          ... on ImageSwatchData {
            thumbnail
          }
        }
      }
    }
  }
}`, {"fragmentName":"ProductListing"}) as unknown as TypedDocumentString<ProductListingFragment, unknown>;
export const AccountAddressFieldsFragmentDoc = new TypedDocumentString(`
    fragment AccountAddressFields on CustomerAddress {
  id
  uid
  firstname
  lastname
  company
  street
  city
  region {
    region_code
    region
    region_id
  }
  postcode
  country_code
  telephone
  default_shipping
  default_billing
}
    `, {"fragmentName":"AccountAddressFields"}) as unknown as TypedDocumentString<AccountAddressFieldsFragment, unknown>;
export const OrderSummaryFieldsFragmentDoc = new TypedDocumentString(`
    fragment OrderSummaryFields on CustomerOrder {
  number
  order_date
  status
  available_actions
  total {
    grand_total {
      value
      currency
    }
  }
  shipping_address {
    firstname
    lastname
  }
  shipments {
    number
    tracking {
      title
      number
    }
  }
  credit_memos {
    number
  }
  items {
    id
    product_name
    quantity_ordered
    quantity_canceled
    product {
      sku
      thumbnail {
        url
        label
      }
    }
  }
}
    `, {"fragmentName":"OrderSummaryFields"}) as unknown as TypedDocumentString<OrderSummaryFieldsFragment, unknown>;
export const WishlistItemsFieldsFragmentDoc = new TypedDocumentString(`
    fragment WishlistItemsFields on Wishlist {
  items_v2(currentPage: 1, pageSize: $pageSize) {
    items {
      id
      product {
        ...ProductTile
        __typename
        stock_status
        only_x_left_in_stock
        ... on CustomizableProductInterface {
          options {
            required
          }
        }
      }
    }
  }
}
    fragment ProductTile on ProductInterface {
  uid
  sku
  name
  url_key
  listing_attributes {
    code
    label
    value
  }
  small_image {
    url
    label
  }
  price_range {
    minimum_price {
      regular_price {
        value
      }
      final_price {
        value
      }
    }
    maximum_price {
      final_price {
        value
      }
    }
  }
  ... on ConfigurableProduct {
    configurable_options {
      attribute_code
      label
      position
      values {
        uid
        label
        swatch_data {
          __typename
          value
          ... on ImageSwatchData {
            thumbnail
          }
        }
      }
    }
  }
}`, {"fragmentName":"WishlistItemsFields"}) as unknown as TypedDocumentString<WishlistItemsFieldsFragment, unknown>;
export const CartDocument = new TypedDocumentString(`
    query Cart($cartId: String!) {
  cart(cart_id: $cartId) {
    ...CartFields
  }
}
    fragment CartFields on Cart {
  total_quantity
  applied_coupons {
    code
  }
  itemsV2(sort: { field: ITEM_ID, order: DESC }, pageSize: 100) {
    items {
      uid
      quantity
      errors {
        message
      }
      not_available_message
      product {
        sku
        name
        url_key
        small_image {
          url
          label
        }
      }
      prices {
        price_including_tax {
          value
        }
        row_total_including_tax {
          value
        }
      }
      ... on ConfigurableCartItem {
        configurable_options {
          option_label
          value_label
        }
        configured_variant {
          sku
          small_image {
            url
            label
          }
        }
        customizable_options {
          label
          values {
            label
            value
          }
        }
      }
      ... on BundleCartItem {
        bundle_options {
          label
          values {
            label
            quantity
          }
        }
        customizable_options {
          label
          values {
            label
            value
          }
        }
      }
      ... on DownloadableCartItem {
        links {
          title
        }
        customizable_options {
          label
          values {
            label
            value
          }
        }
      }
      ... on SimpleCartItem {
        customizable_options {
          label
          values {
            label
            value
          }
        }
      }
      ... on VirtualCartItem {
        customizable_options {
          label
          values {
            label
            value
          }
        }
      }
    }
  }
  prices {
    subtotal_including_tax {
      value
    }
    discounts {
      label
      amount {
        value
      }
    }
    grand_total {
      value
    }
  }
}`) as unknown as TypedDocumentString<CartQuery, CartQueryVariables>;
export const CartQuantityDocument = new TypedDocumentString(`
    query CartQuantity($cartId: String!) {
  cart(cart_id: $cartId) {
    total_quantity
    itemsV2(pageSize: 1) {
      total_count
    }
  }
}
    `) as unknown as TypedDocumentString<CartQuantityQuery, CartQuantityQueryVariables>;
export const CustomerCartIdDocument = new TypedDocumentString(`
    query CustomerCartId {
  customerCart {
    id
  }
}
    `) as unknown as TypedDocumentString<CustomerCartIdQuery, CustomerCartIdQueryVariables>;
export const CreateGuestCartDocument = new TypedDocumentString(`
    mutation CreateGuestCart {
  createGuestCart {
    cart {
      id
    }
  }
}
    `) as unknown as TypedDocumentString<CreateGuestCartMutation, CreateGuestCartMutationVariables>;
export const MergeCartsDocument = new TypedDocumentString(`
    mutation MergeCarts($source: String!, $destination: String!) {
  mergeCarts(source_cart_id: $source, destination_cart_id: $destination) {
    id
  }
}
    `) as unknown as TypedDocumentString<MergeCartsMutation, MergeCartsMutationVariables>;
export const AddToCartDocument = new TypedDocumentString(`
    mutation AddToCart($cartId: String!, $items: [CartItemInput!]!) {
  addProductsToCart(cartId: $cartId, cartItems: $items) {
    user_errors {
      message
    }
    cart {
      ...CartFields
    }
  }
}
    fragment CartFields on Cart {
  total_quantity
  applied_coupons {
    code
  }
  itemsV2(sort: { field: ITEM_ID, order: DESC }, pageSize: 100) {
    items {
      uid
      quantity
      errors {
        message
      }
      not_available_message
      product {
        sku
        name
        url_key
        small_image {
          url
          label
        }
      }
      prices {
        price_including_tax {
          value
        }
        row_total_including_tax {
          value
        }
      }
      ... on ConfigurableCartItem {
        configurable_options {
          option_label
          value_label
        }
        configured_variant {
          sku
          small_image {
            url
            label
          }
        }
        customizable_options {
          label
          values {
            label
            value
          }
        }
      }
      ... on BundleCartItem {
        bundle_options {
          label
          values {
            label
            quantity
          }
        }
        customizable_options {
          label
          values {
            label
            value
          }
        }
      }
      ... on DownloadableCartItem {
        links {
          title
        }
        customizable_options {
          label
          values {
            label
            value
          }
        }
      }
      ... on SimpleCartItem {
        customizable_options {
          label
          values {
            label
            value
          }
        }
      }
      ... on VirtualCartItem {
        customizable_options {
          label
          values {
            label
            value
          }
        }
      }
    }
  }
  prices {
    subtotal_including_tax {
      value
    }
    discounts {
      label
      amount {
        value
      }
    }
    grand_total {
      value
    }
  }
}`) as unknown as TypedDocumentString<AddToCartMutation, AddToCartMutationVariables>;
export const UpdateCartLineDocument = new TypedDocumentString(`
    mutation UpdateCartLine($cartId: String!, $uid: ID!, $quantity: Float!) {
  updateCartItems(
    input: { cart_id: $cartId, cart_items: [{ cart_item_uid: $uid, quantity: $quantity }] }
  ) {
    cart {
      ...CartFields
    }
  }
}
    fragment CartFields on Cart {
  total_quantity
  applied_coupons {
    code
  }
  itemsV2(sort: { field: ITEM_ID, order: DESC }, pageSize: 100) {
    items {
      uid
      quantity
      errors {
        message
      }
      not_available_message
      product {
        sku
        name
        url_key
        small_image {
          url
          label
        }
      }
      prices {
        price_including_tax {
          value
        }
        row_total_including_tax {
          value
        }
      }
      ... on ConfigurableCartItem {
        configurable_options {
          option_label
          value_label
        }
        configured_variant {
          sku
          small_image {
            url
            label
          }
        }
        customizable_options {
          label
          values {
            label
            value
          }
        }
      }
      ... on BundleCartItem {
        bundle_options {
          label
          values {
            label
            quantity
          }
        }
        customizable_options {
          label
          values {
            label
            value
          }
        }
      }
      ... on DownloadableCartItem {
        links {
          title
        }
        customizable_options {
          label
          values {
            label
            value
          }
        }
      }
      ... on SimpleCartItem {
        customizable_options {
          label
          values {
            label
            value
          }
        }
      }
      ... on VirtualCartItem {
        customizable_options {
          label
          values {
            label
            value
          }
        }
      }
    }
  }
  prices {
    subtotal_including_tax {
      value
    }
    discounts {
      label
      amount {
        value
      }
    }
    grand_total {
      value
    }
  }
}`) as unknown as TypedDocumentString<UpdateCartLineMutation, UpdateCartLineMutationVariables>;
export const RemoveCartLineDocument = new TypedDocumentString(`
    mutation RemoveCartLine($cartId: String!, $uid: ID!) {
  removeItemFromCart(input: { cart_id: $cartId, cart_item_uid: $uid }) {
    cart {
      ...CartFields
    }
  }
}
    fragment CartFields on Cart {
  total_quantity
  applied_coupons {
    code
  }
  itemsV2(sort: { field: ITEM_ID, order: DESC }, pageSize: 100) {
    items {
      uid
      quantity
      errors {
        message
      }
      not_available_message
      product {
        sku
        name
        url_key
        small_image {
          url
          label
        }
      }
      prices {
        price_including_tax {
          value
        }
        row_total_including_tax {
          value
        }
      }
      ... on ConfigurableCartItem {
        configurable_options {
          option_label
          value_label
        }
        configured_variant {
          sku
          small_image {
            url
            label
          }
        }
        customizable_options {
          label
          values {
            label
            value
          }
        }
      }
      ... on BundleCartItem {
        bundle_options {
          label
          values {
            label
            quantity
          }
        }
        customizable_options {
          label
          values {
            label
            value
          }
        }
      }
      ... on DownloadableCartItem {
        links {
          title
        }
        customizable_options {
          label
          values {
            label
            value
          }
        }
      }
      ... on SimpleCartItem {
        customizable_options {
          label
          values {
            label
            value
          }
        }
      }
      ... on VirtualCartItem {
        customizable_options {
          label
          values {
            label
            value
          }
        }
      }
    }
  }
  prices {
    subtotal_including_tax {
      value
    }
    discounts {
      label
      amount {
        value
      }
    }
    grand_total {
      value
    }
  }
}`) as unknown as TypedDocumentString<RemoveCartLineMutation, RemoveCartLineMutationVariables>;
export const ApplyCouponDocument = new TypedDocumentString(`
    mutation ApplyCoupon($cartId: String!, $code: String!) {
  applyCouponToCart(input: { cart_id: $cartId, coupon_code: $code }) {
    cart {
      ...CartFields
    }
  }
}
    fragment CartFields on Cart {
  total_quantity
  applied_coupons {
    code
  }
  itemsV2(sort: { field: ITEM_ID, order: DESC }, pageSize: 100) {
    items {
      uid
      quantity
      errors {
        message
      }
      not_available_message
      product {
        sku
        name
        url_key
        small_image {
          url
          label
        }
      }
      prices {
        price_including_tax {
          value
        }
        row_total_including_tax {
          value
        }
      }
      ... on ConfigurableCartItem {
        configurable_options {
          option_label
          value_label
        }
        configured_variant {
          sku
          small_image {
            url
            label
          }
        }
        customizable_options {
          label
          values {
            label
            value
          }
        }
      }
      ... on BundleCartItem {
        bundle_options {
          label
          values {
            label
            quantity
          }
        }
        customizable_options {
          label
          values {
            label
            value
          }
        }
      }
      ... on DownloadableCartItem {
        links {
          title
        }
        customizable_options {
          label
          values {
            label
            value
          }
        }
      }
      ... on SimpleCartItem {
        customizable_options {
          label
          values {
            label
            value
          }
        }
      }
      ... on VirtualCartItem {
        customizable_options {
          label
          values {
            label
            value
          }
        }
      }
    }
  }
  prices {
    subtotal_including_tax {
      value
    }
    discounts {
      label
      amount {
        value
      }
    }
    grand_total {
      value
    }
  }
}`) as unknown as TypedDocumentString<ApplyCouponMutation, ApplyCouponMutationVariables>;
export const RemoveCouponDocument = new TypedDocumentString(`
    mutation RemoveCoupon($cartId: String!) {
  removeCouponFromCart(input: { cart_id: $cartId }) {
    cart {
      ...CartFields
    }
  }
}
    fragment CartFields on Cart {
  total_quantity
  applied_coupons {
    code
  }
  itemsV2(sort: { field: ITEM_ID, order: DESC }, pageSize: 100) {
    items {
      uid
      quantity
      errors {
        message
      }
      not_available_message
      product {
        sku
        name
        url_key
        small_image {
          url
          label
        }
      }
      prices {
        price_including_tax {
          value
        }
        row_total_including_tax {
          value
        }
      }
      ... on ConfigurableCartItem {
        configurable_options {
          option_label
          value_label
        }
        configured_variant {
          sku
          small_image {
            url
            label
          }
        }
        customizable_options {
          label
          values {
            label
            value
          }
        }
      }
      ... on BundleCartItem {
        bundle_options {
          label
          values {
            label
            quantity
          }
        }
        customizable_options {
          label
          values {
            label
            value
          }
        }
      }
      ... on DownloadableCartItem {
        links {
          title
        }
        customizable_options {
          label
          values {
            label
            value
          }
        }
      }
      ... on SimpleCartItem {
        customizable_options {
          label
          values {
            label
            value
          }
        }
      }
      ... on VirtualCartItem {
        customizable_options {
          label
          values {
            label
            value
          }
        }
      }
    }
  }
  prices {
    subtotal_including_tax {
      value
    }
    discounts {
      label
      amount {
        value
      }
    }
    grand_total {
      value
    }
  }
}`) as unknown as TypedDocumentString<RemoveCouponMutation, RemoveCouponMutationVariables>;
export const NavigationDocument = new TypedDocumentString(`
    query Navigation {
  categories {
    items {
      uid
      children {
        uid
        name
        url_path
        include_in_menu
        position
        children {
          uid
          name
          url_path
          include_in_menu
          position
          children {
            uid
            name
            url_path
            include_in_menu
            position
          }
        }
      }
    }
  }
}
    `) as unknown as TypedDocumentString<NavigationQuery, NavigationQueryVariables>;
export const CategoryListingDocument = new TypedDocumentString(`
    query CategoryListing($uid: String!, $pageSize: Int!) {
  categories(filters: { category_uid: { eq: $uid } }) {
    items {
      uid
      name
      url_path
      description
      meta_title
      meta_description
      display_mode
      landing_page
      breadcrumbs {
        category_uid
        category_name
        category_url_path
      }
    }
  }
  products(
    filter: { category_uid: { eq: $uid } }
    sort: { position: ASC }
    pageSize: $pageSize
    currentPage: 1
  ) {
    ...ProductListing
  }
}
    fragment ProductTile on ProductInterface {
  uid
  sku
  name
  url_key
  listing_attributes {
    code
    label
    value
  }
  small_image {
    url
    label
  }
  price_range {
    minimum_price {
      regular_price {
        value
      }
      final_price {
        value
      }
    }
    maximum_price {
      final_price {
        value
      }
    }
  }
  ... on ConfigurableProduct {
    configurable_options {
      attribute_code
      label
      position
      values {
        uid
        label
        swatch_data {
          __typename
          value
          ... on ImageSwatchData {
            thumbnail
          }
        }
      }
    }
  }
}
fragment ProductListing on Products {
  total_count
  page_info {
    current_page
    page_size
    total_pages
  }
  sort_fields {
    default
    options {
      label
      value
    }
  }
  aggregations(filter: { category: { includeDirectChildrenOnly: true } }) {
    attribute_code
    label
    options {
      label
      value
      count
      swatch_data {
        __typename
        value
        ... on ImageSwatchData {
          thumbnail
        }
      }
    }
  }
  items {
    ...ProductTile
  }
}`) as unknown as TypedDocumentString<CategoryListingQuery, CategoryListingQueryVariables>;
export const CategoryProductsDocument = new TypedDocumentString(`
    query CategoryProducts($filter: ProductAttributeFilterInput!, $sort: ProductAttributeSortInput!, $pageSize: Int!, $currentPage: Int!) {
  products(
    filter: $filter
    sort: $sort
    pageSize: $pageSize
    currentPage: $currentPage
  ) {
    ...ProductListing
  }
}
    fragment ProductTile on ProductInterface {
  uid
  sku
  name
  url_key
  listing_attributes {
    code
    label
    value
  }
  small_image {
    url
    label
  }
  price_range {
    minimum_price {
      regular_price {
        value
      }
      final_price {
        value
      }
    }
    maximum_price {
      final_price {
        value
      }
    }
  }
  ... on ConfigurableProduct {
    configurable_options {
      attribute_code
      label
      position
      values {
        uid
        label
        swatch_data {
          __typename
          value
          ... on ImageSwatchData {
            thumbnail
          }
        }
      }
    }
  }
}
fragment ProductListing on Products {
  total_count
  page_info {
    current_page
    page_size
    total_pages
  }
  sort_fields {
    default
    options {
      label
      value
    }
  }
  aggregations(filter: { category: { includeDirectChildrenOnly: true } }) {
    attribute_code
    label
    options {
      label
      value
      count
      swatch_data {
        __typename
        value
        ... on ImageSwatchData {
          thumbnail
        }
      }
    }
  }
  items {
    ...ProductTile
  }
}`) as unknown as TypedDocumentString<CategoryProductsQuery, CategoryProductsQueryVariables>;
export const ProductsBySkuDocument = new TypedDocumentString(`
    query ProductsBySku($skus: [String!]!, $pageSize: Int!) {
  products(filter: { sku: { in: $skus } }, pageSize: $pageSize, currentPage: 1) {
    items {
      ...ProductTile
    }
  }
}
    fragment ProductTile on ProductInterface {
  uid
  sku
  name
  url_key
  listing_attributes {
    code
    label
    value
  }
  small_image {
    url
    label
  }
  price_range {
    minimum_price {
      regular_price {
        value
      }
      final_price {
        value
      }
    }
    maximum_price {
      final_price {
        value
      }
    }
  }
  ... on ConfigurableProduct {
    configurable_options {
      attribute_code
      label
      position
      values {
        uid
        label
        swatch_data {
          __typename
          value
          ... on ImageSwatchData {
            thumbnail
          }
        }
      }
    }
  }
}`) as unknown as TypedDocumentString<ProductsBySkuQuery, ProductsBySkuQueryVariables>;
export const CategoryBlockProductsDocument = new TypedDocumentString(`
    query CategoryBlockProducts($uid: String!, $sort: ProductAttributeSortInput!, $pageSize: Int!) {
  products(
    filter: { category_uid: { eq: $uid } }
    sort: $sort
    pageSize: $pageSize
    currentPage: 1
  ) {
    items {
      ...ProductTile
    }
  }
}
    fragment ProductTile on ProductInterface {
  uid
  sku
  name
  url_key
  listing_attributes {
    code
    label
    value
  }
  small_image {
    url
    label
  }
  price_range {
    minimum_price {
      regular_price {
        value
      }
      final_price {
        value
      }
    }
    maximum_price {
      final_price {
        value
      }
    }
  }
  ... on ConfigurableProduct {
    configurable_options {
      attribute_code
      label
      position
      values {
        uid
        label
        swatch_data {
          __typename
          value
          ... on ImageSwatchData {
            thumbnail
          }
        }
      }
    }
  }
}`) as unknown as TypedDocumentString<CategoryBlockProductsQuery, CategoryBlockProductsQueryVariables>;
export const CategoriesByUidDocument = new TypedDocumentString(`
    query CategoriesByUid($uids: [String!]!) {
  categories(filters: { category_uid: { in: $uids } }, pageSize: 50) {
    items {
      uid
      name
      url_path
      image
    }
  }
}
    `) as unknown as TypedDocumentString<CategoriesByUidQuery, CategoriesByUidQueryVariables>;
export const ProductDocument = new TypedDocumentString(`
    query Product($urlKey: String!) {
  products(filter: { url_key: { eq: $urlKey } }) {
    items {
      __typename
      uid
      sku
      name
      url_key
      image {
        url
        label
      }
      media_gallery {
        __typename
        url
        label
        position
        disabled
      }
      description {
        html
      }
      short_description {
        html
      }
      meta_title
      meta_description
      stock_status
      content_block {
        block_id
        identifier
        blocks_json
        blocks_version
      }
      categories {
        uid
        name
        url_path
        level
        breadcrumbs {
          category_uid
          category_name
          category_url_path
        }
      }
      custom_attributesV2(filters: { is_visible_on_front: true }) {
        items {
          code
          ... on AttributeValue {
            value
          }
          ... on AttributeSelectedOptions {
            selected_options {
              label
            }
          }
        }
      }
      ... on ConfigurableProduct {
        configurable_options {
          attribute_code
          label
          position
          values {
            uid
            label
            swatch_data {
              __typename
              value
              ... on ImageSwatchData {
                thumbnail
              }
            }
          }
        }
        variants {
          attributes {
            code
            uid
            value_index
          }
          product {
            uid
            sku
            image {
              url
              label
            }
          }
        }
      }
      ... on BundleProduct {
        items {
          uid
          title
          required
          type
          position
          options {
            uid
            label
            quantity
            can_change_quantity
            is_default
            position
            product {
              sku
            }
          }
        }
      }
      ... on GroupedProduct {
        items {
          position
          qty
          product {
            uid
            sku
            name
            thumbnail {
              url
              label
            }
          }
        }
      }
      ... on CustomizableProductInterface {
        options {
          __typename
          uid
          title
          required
          sort_order
          ... on CustomizableFieldOption {
            value {
              uid
              max_characters
            }
          }
          ... on CustomizableAreaOption {
            value {
              uid
              max_characters
            }
          }
          ... on CustomizableDateOption {
            value {
              uid
              type
            }
          }
          ... on CustomizableDropDownOption {
            choices: value {
              uid
              title
              sort_order
            }
          }
          ... on CustomizableRadioOption {
            choices: value {
              uid
              title
              sort_order
            }
          }
          ... on CustomizableCheckboxOption {
            choices: value {
              uid
              title
              sort_order
            }
          }
          ... on CustomizableMultipleOption {
            choices: value {
              uid
              title
              sort_order
            }
          }
        }
      }
      ... on DownloadableProduct {
        links_title
        links_purchased_separately
        downloadable_product_links {
          uid
          title
          sort_order
        }
        downloadable_product_samples {
          title
          sort_order
          sample_url
        }
      }
    }
  }
}
    `) as unknown as TypedDocumentString<ProductQuery, ProductQueryVariables>;
export const ProductAttributeMetadataDocument = new TypedDocumentString(`
    query ProductAttributeMetadata {
  attributesList(
    entityType: CATALOG_PRODUCT
    filters: { is_visible_on_front: true }
  ) {
    items {
      code
      label
      frontend_input
    }
  }
}
    `) as unknown as TypedDocumentString<ProductAttributeMetadataQuery, ProductAttributeMetadataQueryVariables>;
export const BrandsDocument = new TypedDocumentString(`
    query Brands($attributes: [AttributeInput!]) {
  customAttributeMetadataV2(attributes: $attributes) {
    items {
      code
      options {
        label
        value
      }
    }
  }
}
    `) as unknown as TypedDocumentString<BrandsQuery, BrandsQueryVariables>;
export const ProductPricesDocument = new TypedDocumentString(`
    query ProductPrices($sku: String!) {
  products(filter: { sku: { eq: $sku } }) {
    items {
      __typename
      uid
      sku
      price_range {
        minimum_price {
          regular_price {
            value
          }
          final_price {
            value
          }
        }
        maximum_price {
          final_price {
            value
          }
        }
      }
      price_tiers {
        quantity
        final_price {
          value
        }
        discount {
          percent_off
        }
      }
      ... on ConfigurableProduct {
        variants {
          product {
            sku
            price_range {
              minimum_price {
                regular_price {
                  value
                }
                final_price {
                  value
                }
              }
            }
            price_tiers {
              quantity
              final_price {
                value
              }
              discount {
                percent_off
              }
            }
          }
        }
      }
      ... on GroupedProduct {
        items {
          product {
            uid
            sku
            price_range {
              minimum_price {
                regular_price {
                  value
                }
                final_price {
                  value
                }
              }
            }
            price_tiers {
              quantity
              final_price {
                value
              }
              discount {
                percent_off
              }
            }
          }
        }
      }
      ... on BundleProduct {
        dynamic_price
        items {
          options {
            uid
            price
            price_type
          }
        }
      }
      ... on DownloadableProduct {
        downloadable_product_links {
          uid
          price
        }
      }
      ... on CustomizableProductInterface {
        options {
          ... on CustomizableFieldOption {
            value {
              uid
              price
              price_type
            }
          }
          ... on CustomizableAreaOption {
            value {
              uid
              price
              price_type
            }
          }
          ... on CustomizableDateOption {
            value {
              uid
              price
              price_type
            }
          }
          ... on CustomizableDropDownOption {
            choices: value {
              uid
              price
              price_type
            }
          }
          ... on CustomizableRadioOption {
            choices: value {
              uid
              price
              price_type
            }
          }
          ... on CustomizableCheckboxOption {
            choices: value {
              uid
              price
              price_type
            }
          }
          ... on CustomizableMultipleOption {
            choices: value {
              uid
              price
              price_type
            }
          }
        }
      }
    }
  }
}
    `) as unknown as TypedDocumentString<ProductPricesQuery, ProductPricesQueryVariables>;
export const ProductStockDocument = new TypedDocumentString(`
    query ProductStock($sku: String!) {
  products(filter: { sku: { eq: $sku } }) {
    items {
      __typename
      uid
      sku
      stock_status
      only_x_left_in_stock
      ... on ConfigurableProduct {
        variants {
          product {
            uid
            sku
            stock_status
            only_x_left_in_stock
          }
        }
      }
      ... on GroupedProduct {
        items {
          product {
            uid
            sku
            stock_status
            only_x_left_in_stock
          }
        }
      }
      ... on BundleProduct {
        items {
          options {
            product {
              uid
              sku
              stock_status
              only_x_left_in_stock
            }
          }
        }
      }
    }
  }
}
    `) as unknown as TypedDocumentString<ProductStockQuery, ProductStockQueryVariables>;
export const ProductRailsDocument = new TypedDocumentString(`
    query ProductRails($sku: String!) {
  products(filter: { sku: { eq: $sku } }) {
    items {
      uid
      sku
      related_products {
        uid
        sku
        name
        url_key
        listing_attributes {
          code
          label
          value
        }
        small_image {
          url
          label
        }
        price_range {
          minimum_price {
            regular_price {
              value
            }
            final_price {
              value
            }
          }
          maximum_price {
            final_price {
              value
            }
          }
        }
        ... on ConfigurableProduct {
          configurable_options {
            attribute_code
            label
            position
            values {
              uid
              label
              swatch_data {
                __typename
                value
                ... on ImageSwatchData {
                  thumbnail
                }
              }
            }
          }
        }
      }
      upsell_products {
        uid
        sku
        name
        url_key
        listing_attributes {
          code
          label
          value
        }
        small_image {
          url
          label
        }
        price_range {
          minimum_price {
            regular_price {
              value
            }
            final_price {
              value
            }
          }
          maximum_price {
            final_price {
              value
            }
          }
        }
        ... on ConfigurableProduct {
          configurable_options {
            attribute_code
            label
            position
            values {
              uid
              label
              swatch_data {
                __typename
                value
                ... on ImageSwatchData {
                  thumbnail
                }
              }
            }
          }
        }
      }
    }
  }
}
    `) as unknown as TypedDocumentString<ProductRailsQuery, ProductRailsQueryVariables>;
export const RouteDocument = new TypedDocumentString(`
    query Route($url: String!) {
  route(url: $url) {
    __typename
    type
    relative_url
    redirect_code
    ... on ProductInterface {
      uid
      sku
      url_key
    }
    ... on CategoryTree {
      uid
      url_key
      url_path
    }
    ... on CmsPage {
      identifier
      page_id
    }
  }
}
    `) as unknown as TypedDocumentString<RouteQuery, RouteQueryVariables>;
export const CmsPageDocument = new TypedDocumentString(`
    query CmsPage($identifier: String!) {
  cmsPage(identifier: $identifier) {
    page_id
    identifier
    title
    meta_title
    content_heading
    meta_description
    blocks_json
    blocks_version
  }
}
    `) as unknown as TypedDocumentString<CmsPageQuery, CmsPageQueryVariables>;
export const CmsBlockDocument = new TypedDocumentString(`
    query CmsBlock($identifier: String!) {
  cmsBlocks(identifiers: [$identifier]) {
    items {
      block_id
      identifier
      blocks_json
      blocks_version
    }
  }
}
    `) as unknown as TypedDocumentString<CmsBlockQuery, CmsBlockQueryVariables>;
export const EditorProductSearchDocument = new TypedDocumentString(`
    query EditorProductSearch($search: String!, $pageSize: Int!, $currentPage: Int!) {
  products(search: $search, pageSize: $pageSize, currentPage: $currentPage) {
    total_count
    page_info {
      current_page
      total_pages
    }
    items {
      uid
      sku
      name
      small_image {
        url
      }
    }
  }
}
    `) as unknown as TypedDocumentString<EditorProductSearchQuery, EditorProductSearchQueryVariables>;
export const EditorProductsBySkuDocument = new TypedDocumentString(`
    query EditorProductsBySku($skus: [String!]!, $pageSize: Int!) {
  products(filter: { sku: { in: $skus } }, pageSize: $pageSize) {
    items {
      ...ProductTile
    }
  }
}
    fragment ProductTile on ProductInterface {
  uid
  sku
  name
  url_key
  listing_attributes {
    code
    label
    value
  }
  small_image {
    url
    label
  }
  price_range {
    minimum_price {
      regular_price {
        value
      }
      final_price {
        value
      }
    }
    maximum_price {
      final_price {
        value
      }
    }
  }
  ... on ConfigurableProduct {
    configurable_options {
      attribute_code
      label
      position
      values {
        uid
        label
        swatch_data {
          __typename
          value
          ... on ImageSwatchData {
            thumbnail
          }
        }
      }
    }
  }
}`) as unknown as TypedDocumentString<EditorProductsBySkuQuery, EditorProductsBySkuQueryVariables>;
export const EditorCategoriesByUidDocument = new TypedDocumentString(`
    query EditorCategoriesByUid($uids: [String!]!, $pageSize: Int!) {
  categories(filters: { category_uid: { in: $uids } }, pageSize: $pageSize) {
    items {
      uid
      name
      url_path
      image
    }
  }
}
    `) as unknown as TypedDocumentString<EditorCategoriesByUidQuery, EditorCategoriesByUidQueryVariables>;
export const EditorCategorySearchDocument = new TypedDocumentString(`
    query EditorCategorySearch($search: String!, $pageSize: Int!, $currentPage: Int!) {
  categories(
    filters: { name: { match: $search } }
    pageSize: $pageSize
    currentPage: $currentPage
  ) {
    total_count
    page_info {
      current_page
      total_pages
    }
    items {
      uid
      name
      url_path
      breadcrumbs {
        category_name
      }
    }
  }
}
    `) as unknown as TypedDocumentString<EditorCategorySearchQuery, EditorCategorySearchQueryVariables>;
export const ContactUsDocument = new TypedDocumentString(`
    mutation ContactUs($input: ContactUsInput!) {
  contactUs(input: $input) {
    status
  }
}
    `) as unknown as TypedDocumentString<ContactUsMutation, ContactUsMutationVariables>;
export const GenerateCustomerTokenDocument = new TypedDocumentString(`
    mutation GenerateCustomerToken($email: String!, $password: String!) {
  generateCustomerToken(email: $email, password: $password) {
    token
  }
}
    `) as unknown as TypedDocumentString<GenerateCustomerTokenMutation, GenerateCustomerTokenMutationVariables>;
export const RevokeCustomerTokenDocument = new TypedDocumentString(`
    mutation RevokeCustomerToken {
  revokeCustomerToken {
    result
  }
}
    `) as unknown as TypedDocumentString<RevokeCustomerTokenMutation, RevokeCustomerTokenMutationVariables>;
export const CreateCustomerDocument = new TypedDocumentString(`
    mutation CreateCustomer($input: CustomerCreateInput!) {
  createCustomerV2(input: $input) {
    customer {
      email
    }
  }
}
    `) as unknown as TypedDocumentString<CreateCustomerMutation, CreateCustomerMutationVariables>;
export const RequestPasswordResetDocument = new TypedDocumentString(`
    mutation RequestPasswordReset($email: String!) {
  requestPasswordResetEmail(email: $email)
}
    `) as unknown as TypedDocumentString<RequestPasswordResetMutation, RequestPasswordResetMutationVariables>;
export const ResetPasswordDocument = new TypedDocumentString(`
    mutation ResetPassword($email: String!, $token: String!, $password: String!) {
  resetPassword(email: $email, resetPasswordToken: $token, newPassword: $password)
}
    `) as unknown as TypedDocumentString<ResetPasswordMutation, ResetPasswordMutationVariables>;
export const ConfirmEmailDocument = new TypedDocumentString(`
    mutation ConfirmEmail($email: String!, $key: String!) {
  confirmEmail(input: { email: $email, confirmation_key: $key }) {
    customer {
      email
    }
  }
}
    `) as unknown as TypedDocumentString<ConfirmEmailMutation, ConfirmEmailMutationVariables>;
export const ConfirmNewsletterSubscriptionDocument = new TypedDocumentString(`
    mutation ConfirmNewsletterSubscription($id: Int!, $code: String!) {
  confirmNewsletterSubscription(input: { id: $id, code: $code }) {
    status
  }
}
    `) as unknown as TypedDocumentString<ConfirmNewsletterSubscriptionMutation, ConfirmNewsletterSubscriptionMutationVariables>;
export const UnsubscribeNewsletterByCodeDocument = new TypedDocumentString(`
    mutation UnsubscribeNewsletterByCode($id: Int!, $code: String!) {
  unsubscribeNewsletterByCode(input: { id: $id, code: $code }) {
    status
  }
}
    `) as unknown as TypedDocumentString<UnsubscribeNewsletterByCodeMutation, UnsubscribeNewsletterByCodeMutationVariables>;
export const ResendConfirmationEmailDocument = new TypedDocumentString(`
    mutation ResendConfirmationEmail($email: String!) {
  resendConfirmationEmail(email: $email)
}
    `) as unknown as TypedDocumentString<ResendConfirmationEmailMutation, ResendConfirmationEmailMutationVariables>;
export const CustomerProfileDocument = new TypedDocumentString(`
    query CustomerProfile {
  customer {
    firstname
    lastname
    email
  }
}
    `) as unknown as TypedDocumentString<CustomerProfileQuery, CustomerProfileQueryVariables>;
export const AccountCustomerDocument = new TypedDocumentString(`
    query AccountCustomer {
  customer {
    firstname
    lastname
    email
    is_subscribed
    addresses {
      ...AccountAddressFields
    }
  }
}
    fragment AccountAddressFields on CustomerAddress {
  id
  uid
  firstname
  lastname
  company
  street
  city
  region {
    region_code
    region
    region_id
  }
  postcode
  country_code
  telephone
  default_shipping
  default_billing
}`) as unknown as TypedDocumentString<AccountCustomerQuery, AccountCustomerQueryVariables>;
export const AccountOrdersDocument = new TypedDocumentString(`
    query AccountOrders($pageSize: Int!, $currentPage: Int!) {
  customer {
    orders(
      pageSize: $pageSize
      currentPage: $currentPage
      sort: { sort_field: CREATED_AT, sort_direction: DESC }
    ) {
      items {
        ...OrderSummaryFields
      }
      page_info {
        current_page
        total_pages
      }
    }
  }
}
    fragment OrderSummaryFields on CustomerOrder {
  number
  order_date
  status
  available_actions
  total {
    grand_total {
      value
      currency
    }
  }
  shipping_address {
    firstname
    lastname
  }
  shipments {
    number
    tracking {
      title
      number
    }
  }
  credit_memos {
    number
  }
  items {
    id
    product_name
    quantity_ordered
    quantity_canceled
    product {
      sku
      thumbnail {
        url
        label
      }
    }
  }
}`) as unknown as TypedDocumentString<AccountOrdersQuery, AccountOrdersQueryVariables>;
export const AccountOrderDocument = new TypedDocumentString(`
    query AccountOrder($number: String!) {
  customer {
    orders(filter: { number: { eq: $number } }, pageSize: 1) {
      items {
        ...OrderSummaryFields
        shipping_method
        payment_methods {
          name
        }
        shipping_address {
          firstname
          lastname
          company
          street
          city
          region
          postcode
          country_code
        }
        items {
          id
          product_name
          product_sku
          product_url_key
          quantity_ordered
          selected_options {
            label
            value
          }
          prices {
            price {
              value
              currency
            }
            row_total {
              value
              currency
            }
          }
        }
        total {
          subtotal_excl_tax {
            value
            currency
          }
          total_shipping {
            value
            currency
          }
          total_tax {
            value
            currency
          }
          discounts {
            label
            amount {
              value
              currency
            }
          }
        }
      }
    }
  }
}
    fragment OrderSummaryFields on CustomerOrder {
  number
  order_date
  status
  available_actions
  total {
    grand_total {
      value
      currency
    }
  }
  shipping_address {
    firstname
    lastname
  }
  shipments {
    number
    tracking {
      title
      number
    }
  }
  credit_memos {
    number
  }
  items {
    id
    product_name
    quantity_ordered
    quantity_canceled
    product {
      sku
      thumbnail {
        url
        label
      }
    }
  }
}`) as unknown as TypedDocumentString<AccountOrderQuery, AccountOrderQueryVariables>;
export const CreateAccountAddressDocument = new TypedDocumentString(`
    mutation CreateAccountAddress($input: CustomerAddressInput!) {
  createCustomerAddress(input: $input) {
    uid
  }
}
    `) as unknown as TypedDocumentString<CreateAccountAddressMutation, CreateAccountAddressMutationVariables>;
export const UpdateAccountAddressDocument = new TypedDocumentString(`
    mutation UpdateAccountAddress($uid: ID!, $input: CustomerAddressInput!) {
  updateCustomerAddressV2(uid: $uid, input: $input) {
    uid
  }
}
    `) as unknown as TypedDocumentString<UpdateAccountAddressMutation, UpdateAccountAddressMutationVariables>;
export const DeleteAccountAddressDocument = new TypedDocumentString(`
    mutation DeleteAccountAddress($uid: ID!) {
  deleteCustomerAddressV2(uid: $uid)
}
    `) as unknown as TypedDocumentString<DeleteAccountAddressMutation, DeleteAccountAddressMutationVariables>;
export const UpdateAccountCustomerDocument = new TypedDocumentString(`
    mutation UpdateAccountCustomer($input: CustomerUpdateInput!) {
  updateCustomerV2(input: $input) {
    customer {
      email
    }
  }
}
    `) as unknown as TypedDocumentString<UpdateAccountCustomerMutation, UpdateAccountCustomerMutationVariables>;
export const UpdateAccountEmailDocument = new TypedDocumentString(`
    mutation UpdateAccountEmail($email: String!, $password: String!) {
  updateCustomerEmail(email: $email, password: $password) {
    customer {
      email
    }
  }
}
    `) as unknown as TypedDocumentString<UpdateAccountEmailMutation, UpdateAccountEmailMutationVariables>;
export const ChangeAccountPasswordDocument = new TypedDocumentString(`
    mutation ChangeAccountPassword($currentPassword: String!, $newPassword: String!) {
  changeCustomerPassword(
    currentPassword: $currentPassword
    newPassword: $newPassword
  ) {
    email
  }
}
    `) as unknown as TypedDocumentString<ChangeAccountPasswordMutation, ChangeAccountPasswordMutationVariables>;
export const ReorderAccountOrderDocument = new TypedDocumentString(`
    mutation ReorderAccountOrder($number: String!) {
  reorderItems(orderNumber: $number) {
    cart {
      id
    }
    userInputErrors {
      message
    }
  }
}
    `) as unknown as TypedDocumentString<ReorderAccountOrderMutation, ReorderAccountOrderMutationVariables>;
export const SearchResultsDocument = new TypedDocumentString(`
    query SearchResults($search: String!, $filter: ProductAttributeFilterInput, $sort: ProductAttributeSortInput, $pageSize: Int!, $currentPage: Int!) {
  products(
    search: $search
    filter: $filter
    sort: $sort
    pageSize: $pageSize
    currentPage: $currentPage
  ) {
    ...ProductListing
  }
}
    fragment ProductTile on ProductInterface {
  uid
  sku
  name
  url_key
  listing_attributes {
    code
    label
    value
  }
  small_image {
    url
    label
  }
  price_range {
    minimum_price {
      regular_price {
        value
      }
      final_price {
        value
      }
    }
    maximum_price {
      final_price {
        value
      }
    }
  }
  ... on ConfigurableProduct {
    configurable_options {
      attribute_code
      label
      position
      values {
        uid
        label
        swatch_data {
          __typename
          value
          ... on ImageSwatchData {
            thumbnail
          }
        }
      }
    }
  }
}
fragment ProductListing on Products {
  total_count
  page_info {
    current_page
    page_size
    total_pages
  }
  sort_fields {
    default
    options {
      label
      value
    }
  }
  aggregations(filter: { category: { includeDirectChildrenOnly: true } }) {
    attribute_code
    label
    options {
      label
      value
      count
      swatch_data {
        __typename
        value
        ... on ImageSwatchData {
          thumbnail
        }
      }
    }
  }
  items {
    ...ProductTile
  }
}`) as unknown as TypedDocumentString<SearchResultsQuery, SearchResultsQueryVariables>;
export const SearchSuggestionsDocument = new TypedDocumentString(`
    query SearchSuggestions($search: String!, $skus: [String!]!, $productCount: Int!, $categoryCount: Int!) {
  products(search: $search, pageSize: $productCount) {
    items {
      uid
      sku
      name
      url_key
      small_image {
        url
        label
      }
    }
  }
  skuMatch: products(filter: { sku: { in: $skus } }, pageSize: 1) {
    items {
      uid
      sku
      name
      url_key
      small_image {
        url
        label
      }
    }
  }
  categories(filters: { name: { match: $search } }, pageSize: $categoryCount) {
    items {
      uid
      name
      url_path
      breadcrumbs {
        category_name
      }
    }
  }
}
    `) as unknown as TypedDocumentString<SearchSuggestionsQuery, SearchSuggestionsQueryVariables>;
export const StorefrontUrlsDocument = new TypedDocumentString(`
    query StorefrontUrls($type: StorefrontUrlTypeEnum!, $after: Int!, $size: Int!) {
  storefrontUrls(type: $type, after_id: $after, page_size: $size) {
    last_id
    has_more
    items {
      id
      relative_url
      updated_at
      is_home
    }
  }
}
    `) as unknown as TypedDocumentString<StorefrontUrlsQuery, StorefrontUrlsQueryVariables>;
export const StorefrontUrlIdsDocument = new TypedDocumentString(`
    query StorefrontUrlIds($type: StorefrontUrlTypeEnum!, $after: Int!, $size: Int!) {
  storefrontUrls(type: $type, after_id: $after, page_size: $size) {
    last_id
    has_more
    items {
      id
    }
  }
}
    `) as unknown as TypedDocumentString<StorefrontUrlIdsQuery, StorefrontUrlIdsQueryVariables>;
export const StoreConfigDocument = new TypedDocumentString(`
    query StoreConfig {
  storeConfig {
    locale
    base_currency_code
    default_display_currency_code
    logo_alt
    store_name
    default_title
    default_description
    title_prefix
    title_suffix
    cms_home_page
  }
}
    `) as unknown as TypedDocumentString<StoreConfigQuery, StoreConfigQueryVariables>;
export const AddressFormDocument = new TypedDocumentString(`
    query AddressForm {
  storeConfig {
    default_country
    locale
  }
  countries {
    id
    full_name_locale
    available_regions {
      id
      code
      name
    }
  }
  customAttributeMetadataV2(
    attributes: [{ attribute_code: "street", entity_type: "customer_address" }]
  ) {
    items {
      code
      ... on CustomerAttributeMetadata {
        multiline_count
      }
    }
  }
}
    `) as unknown as TypedDocumentString<AddressFormQuery, AddressFormQueryVariables>;
export const CustomerWishlistDocument = new TypedDocumentString(`
    query CustomerWishlist($pageSize: Int!) {
  customer {
    wishlists(currentPage: 1, pageSize: 1) {
      ...WishlistItemsFields
    }
  }
}
    fragment ProductTile on ProductInterface {
  uid
  sku
  name
  url_key
  listing_attributes {
    code
    label
    value
  }
  small_image {
    url
    label
  }
  price_range {
    minimum_price {
      regular_price {
        value
      }
      final_price {
        value
      }
    }
    maximum_price {
      final_price {
        value
      }
    }
  }
  ... on ConfigurableProduct {
    configurable_options {
      attribute_code
      label
      position
      values {
        uid
        label
        swatch_data {
          __typename
          value
          ... on ImageSwatchData {
            thumbnail
          }
        }
      }
    }
  }
}
fragment WishlistItemsFields on Wishlist {
  items_v2(currentPage: 1, pageSize: $pageSize) {
    items {
      id
      product {
        ...ProductTile
        __typename
        stock_status
        only_x_left_in_stock
        ... on CustomizableProductInterface {
          options {
            required
          }
        }
      }
    }
  }
}`) as unknown as TypedDocumentString<CustomerWishlistQuery, CustomerWishlistQueryVariables>;
export const AddProductsToWishlistDocument = new TypedDocumentString(`
    mutation AddProductsToWishlist($wishlistId: ID!, $items: [WishlistItemInput!]!, $pageSize: Int!) {
  addProductsToWishlist(wishlistId: $wishlistId, wishlistItems: $items) {
    wishlist {
      ...WishlistItemsFields
    }
    user_errors {
      code
      message
    }
  }
}
    fragment ProductTile on ProductInterface {
  uid
  sku
  name
  url_key
  listing_attributes {
    code
    label
    value
  }
  small_image {
    url
    label
  }
  price_range {
    minimum_price {
      regular_price {
        value
      }
      final_price {
        value
      }
    }
    maximum_price {
      final_price {
        value
      }
    }
  }
  ... on ConfigurableProduct {
    configurable_options {
      attribute_code
      label
      position
      values {
        uid
        label
        swatch_data {
          __typename
          value
          ... on ImageSwatchData {
            thumbnail
          }
        }
      }
    }
  }
}
fragment WishlistItemsFields on Wishlist {
  items_v2(currentPage: 1, pageSize: $pageSize) {
    items {
      id
      product {
        ...ProductTile
        __typename
        stock_status
        only_x_left_in_stock
        ... on CustomizableProductInterface {
          options {
            required
          }
        }
      }
    }
  }
}`) as unknown as TypedDocumentString<AddProductsToWishlistMutation, AddProductsToWishlistMutationVariables>;
export const RemoveProductsFromWishlistDocument = new TypedDocumentString(`
    mutation RemoveProductsFromWishlist($wishlistId: ID!, $ids: [ID!]!, $pageSize: Int!) {
  removeProductsFromWishlist(wishlistId: $wishlistId, wishlistItemsIds: $ids) {
    wishlist {
      ...WishlistItemsFields
    }
    user_errors {
      code
      message
    }
  }
}
    fragment ProductTile on ProductInterface {
  uid
  sku
  name
  url_key
  listing_attributes {
    code
    label
    value
  }
  small_image {
    url
    label
  }
  price_range {
    minimum_price {
      regular_price {
        value
      }
      final_price {
        value
      }
    }
    maximum_price {
      final_price {
        value
      }
    }
  }
  ... on ConfigurableProduct {
    configurable_options {
      attribute_code
      label
      position
      values {
        uid
        label
        swatch_data {
          __typename
          value
          ... on ImageSwatchData {
            thumbnail
          }
        }
      }
    }
  }
}
fragment WishlistItemsFields on Wishlist {
  items_v2(currentPage: 1, pageSize: $pageSize) {
    items {
      id
      product {
        ...ProductTile
        __typename
        stock_status
        only_x_left_in_stock
        ... on CustomizableProductInterface {
          options {
            required
          }
        }
      }
    }
  }
}`) as unknown as TypedDocumentString<RemoveProductsFromWishlistMutation, RemoveProductsFromWishlistMutationVariables>;