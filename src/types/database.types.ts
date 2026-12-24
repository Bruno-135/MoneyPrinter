/**
 * Tipos da base de dados.
 *
 * GERADO A PARTIR DO SCHEMA — não editar à mão.
 * Depois de uma migração nova, correr:
 *
 *     npm run db:types
 *
 * (equivalente a `supabase gen types typescript --linked > src/types/database.types.ts`)
 *
 * EXCEÇÃO, e vale a pena saber porquê: as entradas da vista `region_prospects`
 * (0013), da tabela `city_lookups` (0014) e da vista `businesses_with_stage`
 * (0016) foram acrescentadas à mão. A versão do gerador disponível no
 * ambiente onde foi feita perdia os `?: never` das colunas GERADAS —
 * `website_kind`, `is_food_service`, `has_website`, `search_key` — que são o
 * que impede o código de tentar escrever numa coluna que a base de dados
 * calcula sozinha. Regerar o ficheiro inteiro trocava um bloco novo por essa
 * proteção em todo o schema. Na próxima vez que correres `npm run db:types`
 * com o CLI, confirma que esses `never` continuam lá.
 *
 * Pela mesma razão, as colunas `email*` de `businesses` (e da vista) e as tabelas
 * `nao_contactar` e `emails_enviados` (0040), as tabelas `whatsapp_*` e as
 * funções `whatsapp_reclamar`, `whatsapp_resultado` e `whatsapp_receber` (0045), e o
 * robô — `whatsapp_robo`, `whatsapp_conversas`, `origem`, `whatsapp_reclamar_robo` e
 * `whatsapp_robo_resultado` (0046), e a tabela `pedidos` e as funções `registar_pedido` e
 * `dono_da_agencia` (0033), as colunas `aviso`, `aviso_em` e `aviso_detalhe` e
 * a função `marcar_aviso` (0035), e a tabela `membros_da_equipa` com a função
 * `quem_sou` (0036), também foram acrescentadas à mão. Regerar tudo para
 * as apanhar punha as colunas da vista `businesses_with_stage` todas como
 * anuláveis e partia a fila de contactos — o gerador não sabe o que numa vista
 * é obrigatório, e a correção acima existe precisamente por isso.
 *
 * Também à mão (0079): as tabelas `linkedin_empresas`, `linkedin_pessoas`,
 * `linkedin_contas` e `linkedin_pedidos` e as funções `linkedin_*` que o site
 * chama (as do robô, `linkedin_robo_*` com token, só a VPS as usa).
 *
 * Também à mão (0082): `email_mensagens` e `email_respostas` (caixa única) e as
 * colunas `imap_*` de `email_caixas`.
 *
 * Também à mão (0081): `email_caixas`, `email_campanhas`, `email_destinatarios`
 * e `email_envios` (campanhas de e-mail; as funções `email_robo_*` só a VPS usa).
 *
 * Também à mão (0080): as colunas de e-mail e de qualificação de
 * `linkedin_pessoas` e as de site/formato de `linkedin_empresas`.
 *
 * Também à mão (0069): as colunas `cnpj_fechou_em`, `whatsapp_*` e `maps_*` de
 * `businesses`, `selo_conferido_*` de `cnpj_config` e a tabela `cnpj_fichas`.
 *
 * Também à mão (0072): `businesses.origem`, `whatsapp_conversas.maps_procurado_em`/
 * `maps_procura` e as funções `whatsapp_robo_maps_preparar/_reservar/_gravar`.
 */

export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[];

export type Database = {
  public: {
    Tables: {
      sites_de_exemplo: {
        Row: {
          id: string
          owner_id: string
          codigo: string
          conversa_id: string | null
          numero: string | null
          segmento: string
          nome: string
          cidade: string | null
          pais: string
          business_id: string | null
          site_id: string | null
          site_montado: boolean
          visitas: number
          primeira_visita_em: string | null
          ultima_visita_em: string | null
          criado_em: string
          expira_em: string
        };
        Insert: {
          id?: string
          owner_id: string
          codigo?: string
          conversa_id?: string | null
          numero?: string | null
          segmento: string
          nome: string
          cidade?: string | null
          pais?: string
          business_id?: string | null
          site_id?: string | null
          site_montado?: boolean
          visitas?: number
          primeira_visita_em?: string | null
          ultima_visita_em?: string | null
          criado_em?: string
          expira_em?: string
        };
        Update: {
          id?: string
          owner_id?: string
          codigo?: string
          conversa_id?: string | null
          numero?: string | null
          segmento?: string
          nome?: string
          cidade?: string | null
          pais?: string
          business_id?: string | null
          site_id?: string | null
          site_montado?: boolean
          visitas?: number
          primeira_visita_em?: string | null
          ultima_visita_em?: string | null
          criado_em?: string
          expira_em?: string
        };
        Relationships: [];
      };
      businesses: {
        Row: {
          id: string
          owner_id: string
          region_id: string | null
          google_place_id: string
          name: string
          client_code: string | null
          procura_texto: string | null
          business_category: string
          google_types: string[]
          is_food_service: boolean | null
          formatted_address: string | null
          street: string | null
          street_number: string | null
          postal_code: string | null
          locality: string | null
          admin_area: string | null
          country_code: string
          latitude: number | null
          longitude: number | null
          phone_raw: string | null
          phone_e164: string | null
          phone_country_code: string | null
          phone_country: string | null
          website_url: string | null
          email: string | null
          email_origem: string | null
          email_visto_em: string | null
          has_website: boolean | null
          social_links: Json
          has_social: boolean | null
          rating: number | null
          reviews_count: number | null
          price_level: number | null
          business_status: string | null
          opening_hours: Json | null
          score: number
          score_breakdown: Json
          score_version: number
          score_calculated_at: string | null
          google_raw: Json
          google_photos: Json
          google_reviews: Json
          reviews_fetched_at: string | null
          photos_fetched_at: string | null
          google_fetched_at: string
          details_fetched_at: string | null
          is_archived: boolean
          internal_notes: string | null
          first_seen_at: string
          last_synced_at: string
          created_at: string
          updated_at: string
          website_host: string | null
          website_kind: Database["public"]["Enums"]["website_kind"] | null
          cnpj_fechou_em: string | null
          whatsapp_existe: boolean | null
          whatsapp_numero: string | null
          whatsapp_conferido_em: string | null
          maps_sinal: string | null
          maps_cruzamento: Json | null
          maps_cruzado_em: string | null
          maps_detalhes_em: string | null
          origem: string
        };
        Insert: {
          id?: string
          owner_id?: string
          region_id?: string | null
          google_place_id: string
          name: string
          client_code?: string | null
          procura_texto?: never
          business_category: string
          google_types?: string[]
          is_food_service?: never
          formatted_address?: string | null
          street?: string | null
          street_number?: string | null
          postal_code?: string | null
          locality?: string | null
          admin_area?: string | null
          country_code: string
          latitude?: number | null
          longitude?: number | null
          phone_raw?: string | null
          phone_e164?: string | null
          phone_country_code?: string | null
          phone_country?: string | null
          website_url?: string | null
          email?: string | null
          email_origem?: string | null
          email_visto_em?: string | null
          has_website?: never
          social_links?: Json
          has_social?: never
          rating?: number | null
          reviews_count?: number | null
          price_level?: number | null
          business_status?: string | null
          opening_hours?: Json | null
          score?: number
          score_breakdown?: Json
          score_version?: number
          score_calculated_at?: string | null
          google_raw?: Json
          google_photos?: Json
          google_reviews?: Json
          reviews_fetched_at?: string | null
          photos_fetched_at?: string | null
          google_fetched_at?: string
          details_fetched_at?: string | null
          is_archived?: boolean
          internal_notes?: string | null
          first_seen_at?: string
          last_synced_at?: string
          created_at?: string
          updated_at?: string
          website_host?: never
          website_kind?: never
          cnpj_fechou_em?: string | null
          whatsapp_existe?: boolean | null
          whatsapp_numero?: string | null
          whatsapp_conferido_em?: string | null
          maps_sinal?: string | null
          maps_cruzamento?: Json | null
          maps_cruzado_em?: string | null
          maps_detalhes_em?: string | null
          origem?: string
        };
        Update: {
          id?: string
          owner_id?: string
          region_id?: string | null
          google_place_id?: string
          name?: string
          client_code?: string | null
          procura_texto?: never
          business_category?: string
          google_types?: string[]
          is_food_service?: never
          formatted_address?: string | null
          street?: string | null
          street_number?: string | null
          postal_code?: string | null
          locality?: string | null
          admin_area?: string | null
          country_code?: string
          latitude?: number | null
          longitude?: number | null
          phone_raw?: string | null
          phone_e164?: string | null
          phone_country_code?: string | null
          phone_country?: string | null
          website_url?: string | null
          email?: string | null
          email_origem?: string | null
          email_visto_em?: string | null
          has_website?: never
          social_links?: Json
          has_social?: never
          rating?: number | null
          reviews_count?: number | null
          price_level?: number | null
          business_status?: string | null
          opening_hours?: Json | null
          score?: number
          score_breakdown?: Json
          score_version?: number
          score_calculated_at?: string | null
          google_raw?: Json
          google_photos?: Json
          google_reviews?: Json
          reviews_fetched_at?: string | null
          photos_fetched_at?: string | null
          google_fetched_at?: string
          details_fetched_at?: string | null
          is_archived?: boolean
          internal_notes?: string | null
          first_seen_at?: string
          last_synced_at?: string
          created_at?: string
          updated_at?: string
          website_host?: never
          website_kind?: never
          cnpj_fechou_em?: string | null
          whatsapp_existe?: boolean | null
          whatsapp_numero?: string | null
          whatsapp_conferido_em?: string | null
          maps_sinal?: string | null
          maps_cruzamento?: Json | null
          maps_cruzado_em?: string | null
          maps_detalhes_em?: string | null
          origem?: string
        };
        Relationships: [
          {
            foreignKeyName: "businesses_owner_id_fkey";
            columns: ["owner_id"];
            isOneToOne: false;
            referencedRelation: "users";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "businesses_region_id_fkey";
            columns: ["region_id"];
            isOneToOne: false;
            referencedRelation: "searched_regions";
            referencedColumns: ["id"];
          },
        ];
      };
      city_lookups: {
        Row: {
          id: string
          owner_id: string
          query_key: string
          query_text: string
          country_code: string
          results: Json
          results_count: number
          looked_up_at: string
          created_at: string
        };
        Insert: {
          id?: string
          owner_id?: string
          query_key: string
          query_text: string
          country_code: string
          results?: Json
          results_count?: number
          looked_up_at?: string
          created_at?: string
        };
        Update: {
          id?: string
          owner_id?: string
          query_key?: string
          query_text?: string
          country_code?: string
          results?: Json
          results_count?: number
          looked_up_at?: string
          created_at?: string
        };
        Relationships: [];
      };
      contact_events: {
        Row: {
          business_id: string
          channel: string
          created_at: string
          id: string
          note: string | null
          outcome: string
          owner_id: string
        }
        Insert: {
          business_id: string
          channel?: string
          created_at?: string
          id?: string
          note?: string | null
          outcome: string
          owner_id?: string
        }
        Update: {
          business_id?: string
          channel?: string
          created_at?: string
          id?: string
          note?: string | null
          outcome?: string
          owner_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "contact_events_business_id_fkey"
            columns: ["business_id"]
            isOneToOne: false
            referencedRelation: "businesses"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "contact_events_business_id_fkey"
            columns: ["business_id"]
            isOneToOne: false
            referencedRelation: "businesses_with_stage"
            referencedColumns: ["id"]
          },
        ]
      }
      deal_stage_events: {
        Row: {
          id: string
          owner_id: string
          deal_id: string
          business_id: string
          from_stage: Database["public"]["Enums"]["deal_stage"] | null
          to_stage: Database["public"]["Enums"]["deal_stage"]
          changed_at: string
          changed_by: string | null
          note: string | null
          created_at: string
        };
        Insert: {
          id?: string
          owner_id?: string
          deal_id: string
          business_id: string
          from_stage?: Database["public"]["Enums"]["deal_stage"] | null
          to_stage: Database["public"]["Enums"]["deal_stage"]
          changed_at?: string
          changed_by?: string | null
          note?: string | null
          created_at?: string
        };
        Update: {
          id?: string
          owner_id?: string
          deal_id?: string
          business_id?: string
          from_stage?: Database["public"]["Enums"]["deal_stage"] | null
          to_stage?: Database["public"]["Enums"]["deal_stage"]
          changed_at?: string
          changed_by?: string | null
          note?: string | null
          created_at?: string
        };
        Relationships: [
          {
            foreignKeyName: "deal_stage_events_business_id_fkey";
            columns: ["business_id"];
            isOneToOne: false;
            referencedRelation: "businesses";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "deal_stage_events_changed_by_fkey";
            columns: ["changed_by"];
            isOneToOne: false;
            referencedRelation: "users";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "deal_stage_events_deal_id_fkey";
            columns: ["deal_id"];
            isOneToOne: false;
            referencedRelation: "deals";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "deal_stage_events_owner_id_fkey";
            columns: ["owner_id"];
            isOneToOne: false;
            referencedRelation: "users";
            referencedColumns: ["id"];
          },
        ];
      };
      deals: {
        Row: {
          id: string
          owner_id: string
          business_id: string
          stage: Database["public"]["Enums"]["deal_stage"]
          stage_changed_at: string
          expected_value_cents: number | null
          currency: string
          probability: number | null
          next_action: string | null
          next_action_at: string | null
          first_contacted_at: string | null
          last_contacted_at: string | null
          won_at: string | null
          lost_at: string | null
          lost_reason: string | null
          notes: string | null
          created_at: string
          updated_at: string
        };
        Insert: {
          id?: string
          owner_id?: string
          business_id: string
          stage?: Database["public"]["Enums"]["deal_stage"]
          stage_changed_at?: string
          expected_value_cents?: number | null
          currency?: string
          probability?: number | null
          next_action?: string | null
          next_action_at?: string | null
          first_contacted_at?: string | null
          last_contacted_at?: string | null
          won_at?: string | null
          lost_at?: string | null
          lost_reason?: string | null
          notes?: string | null
          created_at?: string
          updated_at?: string
        };
        Update: {
          id?: string
          owner_id?: string
          business_id?: string
          stage?: Database["public"]["Enums"]["deal_stage"]
          stage_changed_at?: string
          expected_value_cents?: number | null
          currency?: string
          probability?: number | null
          next_action?: string | null
          next_action_at?: string | null
          first_contacted_at?: string | null
          last_contacted_at?: string | null
          won_at?: string | null
          lost_at?: string | null
          lost_reason?: string | null
          notes?: string | null
          created_at?: string
          updated_at?: string
        };
        Relationships: [
          {
            foreignKeyName: "deals_business_id_fkey";
            columns: ["business_id"];
            isOneToOne: false;
            referencedRelation: "businesses";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "deals_owner_id_fkey";
            columns: ["owner_id"];
            isOneToOne: false;
            referencedRelation: "users";
            referencedColumns: ["id"];
          },
        ];
      };
      client_code_counters: {
        Row: {
          last_number: number;
          owner_id: string;
          updated_at: string;
        };
        Insert: {
          last_number?: number;
          owner_id: string;
          updated_at?: string;
        };
        Update: {
          last_number?: number;
          owner_id?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      client_services: {
        Row: {
          business_id: string;
          cancelled_at: string | null;
          created_at: string;
          currency: string;
          id: string;
          is_monthly: boolean;
          notes: string | null;
          owner_id: string;
          service_slug: string;
          sold_at: string;
          updated_at: string;
          value_cents: number | null;
        };
        Insert: {
          business_id: string;
          cancelled_at?: string | null;
          created_at?: string;
          currency?: string;
          id?: string;
          is_monthly?: boolean;
          notes?: string | null;
          owner_id?: string;
          service_slug: string;
          sold_at?: string;
          updated_at?: string;
          value_cents?: number | null;
        };
        Update: {
          business_id?: string;
          cancelled_at?: string | null;
          created_at?: string;
          currency?: string;
          id?: string;
          is_monthly?: boolean;
          notes?: string | null;
          owner_id?: string;
          service_slug?: string;
          sold_at?: string;
          updated_at?: string;
          value_cents?: number | null;
        };
        Relationships: [
          {
            foreignKeyName: "client_services_business_id_fkey";
            columns: ["business_id"];
            isOneToOne: false;
            referencedRelation: "businesses";
            referencedColumns: ["id"];
          },
        ];
      };
      generated_sites: {
        Row: {
          ai_brief: string | null
          ai_generated_at: string | null
          ai_input_tokens: number | null
          ai_model: string | null
          ai_output_tokens: number | null
          custom_html: string | null
          id: string
          owner_id: string
          business_id: string
          template: Database["public"]["Enums"]["site_template"]
          status: Database["public"]["Enums"]["site_status"]
          title: string | null
          content: Json
          theme: Json
          public_code: string
          published_at: string | null
          expires_at: string
          whatsapp_number_e164: string | null
          whatsapp_country: string | null
          whatsapp_greeting: string | null
          pdf_storage_path: string | null
          pdf_generated_at: string | null
          version: number
          created_at: string
          updated_at: string
          sold_at: string | null
        };
        Insert: {
          ai_brief?: string | null
          ai_generated_at?: string | null
          ai_input_tokens?: number | null
          ai_model?: string | null
          ai_output_tokens?: number | null
          custom_html?: string | null
          id?: string
          owner_id?: string
          business_id: string
          template?: Database["public"]["Enums"]["site_template"]
          status?: Database["public"]["Enums"]["site_status"]
          title?: string | null
          content?: Json
          theme?: Json
          public_code?: string
          published_at?: string | null
          expires_at?: string
          whatsapp_number_e164?: string | null
          whatsapp_country?: string | null
          whatsapp_greeting?: string | null
          pdf_storage_path?: string | null
          pdf_generated_at?: string | null
          version?: number
          created_at?: string
          updated_at?: string
          sold_at?: string | null
        };
        Update: {
          ai_brief?: string | null
          ai_generated_at?: string | null
          ai_input_tokens?: number | null
          ai_model?: string | null
          ai_output_tokens?: number | null
          custom_html?: string | null
          id?: string
          owner_id?: string
          business_id?: string
          template?: Database["public"]["Enums"]["site_template"]
          status?: Database["public"]["Enums"]["site_status"]
          title?: string | null
          content?: Json
          theme?: Json
          public_code?: string
          published_at?: string | null
          expires_at?: string
          whatsapp_number_e164?: string | null
          whatsapp_country?: string | null
          whatsapp_greeting?: string | null
          pdf_storage_path?: string | null
          pdf_generated_at?: string | null
          version?: number
          created_at?: string
          updated_at?: string
          sold_at?: string | null
        };
        Relationships: [
          {
            foreignKeyName: "generated_sites_business_id_fkey";
            columns: ["business_id"];
            isOneToOne: false;
            referencedRelation: "businesses";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "generated_sites_owner_id_fkey";
            columns: ["owner_id"];
            isOneToOne: false;
            referencedRelation: "users";
            referencedColumns: ["id"];
          },
        ];
      };
      menu_items: {
        Row: {
          id: string
          owner_id: string
          site_id: string
          section: string
          name: string
          description: string | null
          price_cents: number | null
          currency: string
          image_url: string | null
          allergens: string[]
          position: number
          is_available: boolean
          is_highlight: boolean
          created_at: string
          updated_at: string
        };
        Insert: {
          id?: string
          owner_id?: string
          site_id: string
          section?: string
          name: string
          description?: string | null
          price_cents?: number | null
          currency?: string
          image_url?: string | null
          allergens?: string[]
          position?: number
          is_available?: boolean
          is_highlight?: boolean
          created_at?: string
          updated_at?: string
        };
        Update: {
          id?: string
          owner_id?: string
          site_id?: string
          section?: string
          name?: string
          description?: string | null
          price_cents?: number | null
          currency?: string
          image_url?: string | null
          allergens?: string[]
          position?: number
          is_available?: boolean
          is_highlight?: boolean
          created_at?: string
          updated_at?: string
        };
        Relationships: [
          {
            foreignKeyName: "menu_items_owner_id_fkey";
            columns: ["owner_id"];
            isOneToOne: false;
            referencedRelation: "users";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "menu_items_site_id_fkey";
            columns: ["site_id"];
            isOneToOne: false;
            referencedRelation: "generated_sites";
            referencedColumns: ["id"];
          },
        ];
      };
      region_searches: {
        Row: {
          id: string
          owner_id: string
          region_id: string
          provider: string
          endpoint: string
          request_params: Json
          response_raw: Json
          http_status: number | null
          results_count: number
          page_token: string | null
          next_page_token: string | null
          error_message: string | null
          requested_at: string
          created_at: string
          grid_cell_key: string | null
        };
        Insert: {
          id?: string
          owner_id?: string
          region_id: string
          provider?: string
          endpoint: string
          request_params?: Json
          response_raw?: Json
          http_status?: number | null
          results_count?: number
          page_token?: string | null
          next_page_token?: string | null
          error_message?: string | null
          requested_at?: string
          created_at?: string
          grid_cell_key?: string | null
        };
        Update: {
          id?: string
          owner_id?: string
          region_id?: string
          provider?: string
          endpoint?: string
          request_params?: Json
          response_raw?: Json
          http_status?: number | null
          results_count?: number
          page_token?: string | null
          next_page_token?: string | null
          error_message?: string | null
          requested_at?: string
          created_at?: string
          grid_cell_key?: string | null
        };
        Relationships: [
          {
            foreignKeyName: "region_searches_owner_id_fkey";
            columns: ["owner_id"];
            isOneToOne: false;
            referencedRelation: "users";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "region_searches_region_id_fkey";
            columns: ["region_id"];
            isOneToOne: false;
            referencedRelation: "searched_regions";
            referencedColumns: ["id"];
          },
        ];
      };
      searched_regions: {
        Row: {
          id: string
          owner_id: string
          label: string
          business_category: string
          country_code: string
          locality: string | null
          admin_area: string | null
          postal_code: string | null
          center_lat: number | null
          center_lng: number | null
          radius_meters: number | null
          search_query: string | null
          search_key: string | null
          first_searched_at: string
          last_searched_at: string
          search_count: number
          places_found: number
          new_places_last_search: number
          next_page_token: string | null
          is_exhausted: boolean
          notes: string | null
          created_at: string
          updated_at: string
          grid_radius_meters: number | null
          grid_cells_total: number
          saturated_cells: number
        };
        Insert: {
          id?: string
          owner_id?: string
          label: string
          business_category: string
          country_code: string
          locality?: string | null
          admin_area?: string | null
          postal_code?: string | null
          center_lat?: number | null
          center_lng?: number | null
          radius_meters?: number | null
          search_query?: string | null
          search_key?: never
          first_searched_at?: string
          last_searched_at?: string
          search_count?: number
          places_found?: number
          new_places_last_search?: number
          next_page_token?: string | null
          is_exhausted?: boolean
          notes?: string | null
          created_at?: string
          updated_at?: string
          grid_radius_meters?: number | null
          grid_cells_total?: number
          saturated_cells?: number
        };
        Update: {
          id?: string
          owner_id?: string
          label?: string
          business_category?: string
          country_code?: string
          locality?: string | null
          admin_area?: string | null
          postal_code?: string | null
          center_lat?: number | null
          center_lng?: number | null
          radius_meters?: number | null
          search_query?: string | null
          search_key?: never
          first_searched_at?: string
          last_searched_at?: string
          search_count?: number
          places_found?: number
          new_places_last_search?: number
          next_page_token?: string | null
          is_exhausted?: boolean
          notes?: string | null
          created_at?: string
          updated_at?: string
          grid_radius_meters?: number | null
          grid_cells_total?: number
          saturated_cells?: number
        };
        Relationships: [
          {
            foreignKeyName: "searched_regions_owner_id_fkey";
            columns: ["owner_id"];
            isOneToOne: false;
            referencedRelation: "users";
            referencedColumns: ["id"];
          },
        ];
      };
      site_pages: {
        Row: {
          ai_brief: string | null;
          ai_generated_at: string | null;
          ai_input_tokens: number | null;
          ai_model: string | null;
          ai_output_tokens: number | null;
          created_at: string;
          custom_html: string | null;
          id: string;
          ordem: number;
          owner_id: string;
          site_id: string;
          slug: string;
          title: string;
          updated_at: string;
        };
        Insert: {
          ai_brief?: string | null;
          ai_generated_at?: string | null;
          ai_input_tokens?: number | null;
          ai_model?: string | null;
          ai_output_tokens?: number | null;
          created_at?: string;
          custom_html?: string | null;
          id?: string;
          ordem?: number;
          owner_id?: string;
          site_id: string;
          slug: string;
          title: string;
          updated_at?: string;
        };
        Update: {
          ai_brief?: string | null;
          ai_generated_at?: string | null;
          ai_input_tokens?: number | null;
          ai_model?: string | null;
          ai_output_tokens?: number | null;
          created_at?: string;
          custom_html?: string | null;
          id?: string;
          ordem?: number;
          owner_id?: string;
          site_id?: string;
          slug?: string;
          title?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "site_pages_site_id_fkey";
            columns: ["site_id"];
            isOneToOne: false;
            referencedRelation: "generated_sites";
            referencedColumns: ["id"];
          },
        ];
      };
      site_clicks: {
        Row: {
          id: string
          owner_id: string
          site_id: string
          business_id: string | null
          menu_item_id: string | null
          visit_id: string | null
          target: Database["public"]["Enums"]["click_target"]
          target_value: string | null
          clicked_at: string
          session_id: string | null
          visitor_hash: string | null
          created_at: string
        };
        Insert: {
          id?: string
          owner_id: string
          site_id: string
          business_id?: string | null
          menu_item_id?: string | null
          visit_id?: string | null
          target: Database["public"]["Enums"]["click_target"]
          target_value?: string | null
          clicked_at?: string
          session_id?: string | null
          visitor_hash?: string | null
          created_at?: string
        };
        Update: {
          id?: string
          owner_id?: string
          site_id?: string
          business_id?: string | null
          menu_item_id?: string | null
          visit_id?: string | null
          target?: Database["public"]["Enums"]["click_target"]
          target_value?: string | null
          clicked_at?: string
          session_id?: string | null
          visitor_hash?: string | null
          created_at?: string
        };
        Relationships: [
          {
            foreignKeyName: "site_clicks_business_id_fkey";
            columns: ["business_id"];
            isOneToOne: false;
            referencedRelation: "businesses";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "site_clicks_menu_item_id_fkey";
            columns: ["menu_item_id"];
            isOneToOne: false;
            referencedRelation: "menu_items";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "site_clicks_owner_id_fkey";
            columns: ["owner_id"];
            isOneToOne: false;
            referencedRelation: "users";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "site_clicks_site_id_fkey";
            columns: ["site_id"];
            isOneToOne: false;
            referencedRelation: "generated_sites";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "site_clicks_visit_id_fkey";
            columns: ["visit_id"];
            isOneToOne: false;
            referencedRelation: "site_visits";
            referencedColumns: ["id"];
          },
        ];
      };
      site_products: {
        Row: {
          cor: string | null;
          created_at: string;
          currency: string;
          description: string | null;
          destaque: boolean;
          esgotado: boolean;
          estado: string;
          familia: string | null;
          ficha: Json;
          fotos: Json;
          id: string;
          name: string;
          nota_do_estado: string | null;
          old_price_cents: number | null;
          ordem: number;
          owner_id: string;
          price_cents: number | null;
          ref: string;
          site_id: string;
          tamanhos: string[];
          tipo: string | null;
          updated_at: string;
        };
        Insert: {
          cor?: string | null;
          created_at?: string;
          currency?: string;
          description?: string | null;
          destaque?: boolean;
          esgotado?: boolean;
          estado?: string;
          familia?: string | null;
          ficha?: Json;
          fotos?: Json;
          id?: string;
          name: string;
          nota_do_estado?: string | null;
          old_price_cents?: number | null;
          ordem?: number;
          owner_id?: string;
          price_cents?: number | null;
          ref: string;
          site_id: string;
          tamanhos?: string[];
          tipo?: string | null;
          updated_at?: string;
        };
        Update: {
          cor?: string | null;
          created_at?: string;
          currency?: string;
          description?: string | null;
          destaque?: boolean;
          esgotado?: boolean;
          estado?: string;
          familia?: string | null;
          ficha?: Json;
          fotos?: Json;
          id?: string;
          name?: string;
          nota_do_estado?: string | null;
          old_price_cents?: number | null;
          ordem?: number;
          owner_id?: string;
          price_cents?: number | null;
          ref?: string;
          site_id?: string;
          tamanhos?: string[];
          tipo?: string | null;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "site_products_site_id_fkey";
            columns: ["site_id"];
            isOneToOne: false;
            referencedRelation: "generated_sites";
            referencedColumns: ["id"];
          },
        ];
      };
      site_visits: {
        Row: {
          id: string
          owner_id: string
          site_id: string
          business_id: string | null
          visited_at: string
          visitor_hash: string | null
          session_id: string | null
          is_first_visit: boolean
          referrer: string | null
          utm_source: string | null
          utm_medium: string | null
          utm_campaign: string | null
          device_type: string | null
          user_agent: string | null
          country_code: string | null
          city: string | null
          created_at: string
        };
        Insert: {
          id?: string
          owner_id: string
          site_id: string
          business_id?: string | null
          visited_at?: string
          visitor_hash?: string | null
          session_id?: string | null
          is_first_visit?: boolean
          referrer?: string | null
          utm_source?: string | null
          utm_medium?: string | null
          utm_campaign?: string | null
          device_type?: string | null
          user_agent?: string | null
          country_code?: string | null
          city?: string | null
          created_at?: string
        };
        Update: {
          id?: string
          owner_id?: string
          site_id?: string
          business_id?: string | null
          visited_at?: string
          visitor_hash?: string | null
          session_id?: string | null
          is_first_visit?: boolean
          referrer?: string | null
          utm_source?: string | null
          utm_medium?: string | null
          utm_campaign?: string | null
          device_type?: string | null
          user_agent?: string | null
          country_code?: string | null
          city?: string | null
          created_at?: string
        };
        Relationships: [
          {
            foreignKeyName: "site_visits_business_id_fkey";
            columns: ["business_id"];
            isOneToOne: false;
            referencedRelation: "businesses";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "site_visits_owner_id_fkey";
            columns: ["owner_id"];
            isOneToOne: false;
            referencedRelation: "users";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "site_visits_site_id_fkey";
            columns: ["site_id"];
            isOneToOne: false;
            referencedRelation: "generated_sites";
            referencedColumns: ["id"];
          },
        ];
      };
      google_photo_uris: {
        Row: {
          created_at: string;
          fetched_at: string;
          id: string;
          max_width_px: number;
          owner_id: string;
          photo_name: string;
          photo_uri: string;
        };
        Insert: {
          created_at?: string;
          fetched_at?: string;
          id?: string;
          max_width_px: number;
          owner_id?: string;
          photo_name: string;
          photo_uri: string;
        };
        Update: {
          created_at?: string;
          fetched_at?: string;
          id?: string;
          max_width_px?: number;
          owner_id?: string;
          photo_name?: string;
          photo_uri?: string;
        };
        Relationships: [];
      };
      outreach_messages: {
        Row: {
          business_id: string;
          created_at: string;
          id: string;
          input_tokens: number | null;
          kind: string;
          model: string | null;
          output_tokens: number | null;
          owner_id: string;
          updated_at: string;
          variants: Json;
        };
        Insert: {
          business_id: string;
          created_at?: string;
          id?: string;
          input_tokens?: number | null;
          kind?: string;
          model?: string | null;
          output_tokens?: number | null;
          owner_id?: string;
          updated_at?: string;
          variants?: Json;
        };
        Update: {
          business_id?: string;
          created_at?: string;
          id?: string;
          input_tokens?: number | null;
          kind?: string;
          model?: string | null;
          output_tokens?: number | null;
          owner_id?: string;
          updated_at?: string;
          variants?: Json;
        };
        Relationships: [];
      };
      stock_photos: {
        Row: {
          created_at: string;
          fetched_at: string;
          id: string;
          orientation: string;
          owner_id: string;
          provider: string;
          query_key: string;
          query_text: string;
          results: Json;
          results_count: number;
        };
        Insert: {
          created_at?: string;
          fetched_at?: string;
          id?: string;
          orientation?: string;
          owner_id?: string;
          provider?: string;
          query_key: string;
          query_text: string;
          results?: Json;
          results_count?: number;
        };
        Update: {
          created_at?: string;
          fetched_at?: string;
          id?: string;
          orientation?: string;
          owner_id?: string;
          provider?: string;
          query_key?: string;
          query_text?: string;
          results?: Json;
          results_count?: number;
        };
        Relationships: [];
      };
      membros_da_equipa: {
        Row: {
          id: string;
          dono_id: string;
          papel: string;
          user_id: string;
          nome: string;
          email: string;
          permissoes: string[];
          ativo: boolean;
          created_at: string;
        };
        Insert: {
          id?: string;
          dono_id: string;
          papel?: string;
          user_id: string;
          nome: string;
          email: string;
          permissoes?: string[];
          ativo?: boolean;
          created_at?: string;
        };
        Update: {
          id?: string;
          dono_id?: string;
          papel?: string;
          user_id?: string;
          nome?: string;
          email?: string;
          permissoes?: string[];
          ativo?: boolean;
          created_at?: string;
        };
        Relationships: [];
      };
      nao_contactar: {
        Row: {
          id: string
          owner_id: string
          business_id: string | null
          email: string | null
          motivo: string | null
          telefone: string | null
          created_at: string
        }
        Insert: {
          id?: string
          owner_id?: string
          business_id?: string | null
          email?: string | null
          motivo?: string | null
          telefone?: string | null
          created_at?: string
        }
        Update: {
          id?: string
          owner_id?: string
          business_id?: string | null
          email?: string | null
          motivo?: string | null
          telefone?: string | null
          created_at?: string
        }
        Relationships: []
      }
      whatsapp_chips: {
        Row: {
          id: string
          owner_id: string
          instancia: string
          nome: string
          numero: string | null
          pais: string
          estado: string
          ativo: boolean
          limite_diario: number
          intervalo_min: number
          proximo_envio_em: string
          falhas_seguidas: number
          travado_motivo: string | null
          aquecer: boolean
          aquecimento_desde: string
          proximo_aquecimento_em: string
          webhook_token: string
          created_at: string
          updated_at: string
        }
        Insert: {
          id?: string
          owner_id?: string
          instancia: string
          nome?: string
          numero?: string | null
          pais?: string
          estado?: string
          ativo?: boolean
          limite_diario?: number
          intervalo_min?: number
          proximo_envio_em?: string
          falhas_seguidas?: number
          travado_motivo?: string | null
          aquecer?: boolean
          aquecimento_desde?: string
          proximo_aquecimento_em?: string
          webhook_token?: string
          created_at?: string
          updated_at?: string
        }
        Update: {
          id?: string
          owner_id?: string
          instancia?: string
          nome?: string
          numero?: string | null
          pais?: string
          estado?: string
          ativo?: boolean
          limite_diario?: number
          intervalo_min?: number
          proximo_envio_em?: string
          falhas_seguidas?: number
          travado_motivo?: string | null
          aquecer?: boolean
          aquecimento_desde?: string
          proximo_aquecimento_em?: string
          webhook_token?: string
          created_at?: string
          updated_at?: string
        }
        Relationships: []
      }
      whatsapp_campanhas: {
        Row: {
          id: string
          owner_id: string
          nome: string
          tipo: string
          estado: string
          chips: string[]
          hora_inicio: number
          hora_fim: number
          criada_por: string | null
          terminada_em: string | null
          created_at: string
          updated_at: string
        }
        Insert: {
          id?: string
          owner_id?: string
          nome: string
          tipo?: string
          estado?: string
          chips?: string[]
          hora_inicio?: number
          hora_fim?: number
          criada_por?: string | null
          terminada_em?: string | null
          created_at?: string
          updated_at?: string
        }
        Update: {
          id?: string
          owner_id?: string
          nome?: string
          tipo?: string
          estado?: string
          chips?: string[]
          hora_inicio?: number
          hora_fim?: number
          criada_por?: string | null
          terminada_em?: string | null
          created_at?: string
          updated_at?: string
        }
        Relationships: []
      }
      whatsapp_envios: {
        Row: {
          id: string
          owner_id: string
          campanha_id: string
          business_id: string | null
          chip_id: string | null
          numero: string
          pais: string
          nome: string | null
          texto: string
          ordem: number
          estado: string
          erro: string | null
          mensagem_id: string | null
          tentado_em: string | null
          enviado_em: string | null
          respondeu_em: string | null
          aquecimento: boolean
          created_at: string
        }
        Insert: {
          id?: string
          owner_id?: string
          campanha_id: string
          business_id?: string | null
          chip_id?: string | null
          numero: string
          pais?: string
          nome?: string | null
          texto: string
          ordem?: number
          estado?: string
          erro?: string | null
          mensagem_id?: string | null
          tentado_em?: string | null
          enviado_em?: string | null
          respondeu_em?: string | null
          aquecimento?: boolean
          created_at?: string
        }
        Update: {
          id?: string
          owner_id?: string
          campanha_id?: string
          business_id?: string | null
          chip_id?: string | null
          numero?: string
          pais?: string
          nome?: string | null
          texto?: string
          ordem?: number
          estado?: string
          erro?: string | null
          mensagem_id?: string | null
          tentado_em?: string | null
          enviado_em?: string | null
          respondeu_em?: string | null
          aquecimento?: boolean
          created_at?: string
        }
        Relationships: []
      }
      whatsapp_mensagens: {
        Row: {
          id: string
          owner_id: string
          chip_id: string
          numero: string
          business_id: string | null
          de_mim: boolean
          texto: string | null
          tipo: string
          nome_contacto: string | null
          mensagem_id: string | null
          enviada_em: string
          lida: boolean
          origem: string | null
          created_at: string
        }
        Insert: {
          id?: string
          owner_id: string
          chip_id: string
          numero: string
          business_id?: string | null
          de_mim: boolean
          texto?: string | null
          tipo?: string
          nome_contacto?: string | null
          mensagem_id?: string | null
          enviada_em?: string
          lida?: boolean
          origem?: string | null
          created_at?: string
        }
        Update: {
          id?: string
          owner_id?: string
          chip_id?: string
          numero?: string
          business_id?: string | null
          de_mim?: boolean
          texto?: string | null
          tipo?: string
          nome_contacto?: string | null
          mensagem_id?: string | null
          enviada_em?: string
          lida?: boolean
          origem?: string | null
          created_at?: string
        }
        Relationships: []
      }
      whatsapp_aquecimento_numeros: {
        Row: {
          id: string
          owner_id: string
          numero: string
          nome: string
          pais: string
          created_at: string
        }
        Insert: {
          id?: string
          owner_id?: string
          numero: string
          nome?: string
          pais?: string
          created_at?: string
        }
        Update: {
          id?: string
          owner_id?: string
          numero?: string
          nome?: string
          pais?: string
          created_at?: string
        }
        Relationships: []
      }
      instagram_contas: {
        Row: {
          id: string
          owner_id: string
          ig_id: string
          username: string
          business_id: string | null
          subscrito: boolean
          erro: string | null
          ligada_em: string
          updated_at: string
        }
        Insert: {
          id?: string
          owner_id?: string
          ig_id: string
          username?: string
          business_id?: string | null
          subscrito?: boolean
          erro?: string | null
          ligada_em?: string
          updated_at?: string
        }
        Update: {
          subscrito?: boolean
          erro?: string | null
          username?: string
          updated_at?: string
        }
        Relationships: []
      }
      instagram_mensagens: {
        Row: {
          id: string
          owner_id: string
          conta_id: string
          evento_id: string
          tipo: 'dm' | 'comentario' | 'mencao_story' | 'resposta_story' | 'anuncio' | 'botao'
          direcao: 'entrada' | 'saida'
          igsid: string
          username: string | null
          texto: string | null
          comentario_id: string | null
          media_id: string | null
          media_tipo: string | null
          payload: Json
          quando: string
          created_at: string
          respondido_em: string | null
          origem: 'painel' | 'gatilho' | 'instagram' | 'robo' | null
        }
        Insert: Record<string, never>
        Update: Record<string, never>
        Relationships: []
      }
      instagram_config: {
        Row: {
          owner_id: string
          whatsapp_numero: string | null
          texto_whatsapp: string
          robo_ativo: boolean
          updated_at: string
        }
        Insert: {
          owner_id?: string
          whatsapp_numero?: string | null
          texto_whatsapp?: string
          robo_ativo?: boolean
          updated_at?: string
        }
        Update: {
          whatsapp_numero?: string | null
          texto_whatsapp?: string
          robo_ativo?: boolean
          updated_at?: string
        }
        Relationships: []
      }
      instagram_gatilhos: {
        Row: {
          id: string
          owner_id: string
          nome: string
          ativo: boolean
          onde: string[]
          palavras: string[]
          resposta: string
          resposta_publica: string | null
          uma_vez: boolean
          created_at: string
        }
        Insert: {
          id?: string
          owner_id?: string
          nome: string
          ativo?: boolean
          onde?: string[]
          palavras?: string[]
          resposta: string
          resposta_publica?: string | null
          uma_vez?: boolean
          created_at?: string
        }
        Update: {
          nome?: string
          ativo?: boolean
          onde?: string[]
          palavras?: string[]
          resposta?: string
          resposta_publica?: string | null
          uma_vez?: boolean
        }
        Relationships: []
      }
      instagram_gatilho_envios: {
        Row: {
          id: string
          owner_id: string
          gatilho_id: string
          mensagem_id: string | null
          igsid: string
          unico: boolean
          estado: 'a_enviar' | 'enviado' | 'falhou'
          erro: string | null
          created_at: string
          enviado_em: string | null
        }
        Insert: Record<string, never>
        Update: Record<string, never>
        Relationships: []
      }
      cnpj_config: {
        Row: {
          owner_id: string
          ufs: string[]
          segmentos: string[]
          cnae_segmento: Json
          portes: string[]
          incluir_mei: boolean
          so_celular: boolean
          abertas_desde: string | null
          capital_max_cents: number | null
          limite_linhas: number
          ufs_por_segmento: Json
          importacao_ativa: string | null
          pedido_em: string | null
          updated_at: string
          selo_conferido_importacao: string | null
          selo_conferido_em: string | null
        }
        Insert: {
          owner_id?: string
          ufs?: string[]
          segmentos?: string[]
          cnae_segmento?: Json
          portes?: string[]
          incluir_mei?: boolean
          so_celular?: boolean
          abertas_desde?: string | null
          capital_max_cents?: number | null
          limite_linhas?: number
          ufs_por_segmento?: Json
          importacao_ativa?: string | null
          pedido_em?: string | null
          updated_at?: string
          selo_conferido_importacao?: string | null
          selo_conferido_em?: string | null
        }
        Update: {
          ufs?: string[]
          segmentos?: string[]
          cnae_segmento?: Json
          portes?: string[]
          incluir_mei?: boolean
          so_celular?: boolean
          abertas_desde?: string | null
          capital_max_cents?: number | null
          limite_linhas?: number
          ufs_por_segmento?: Json
          pedido_em?: string | null
          updated_at?: string
          selo_conferido_importacao?: string | null
          selo_conferido_em?: string | null
        }
        Relationships: []
      }
      email_caixas: {
        Row: {
          id: string
          owner_id: string
          nome: string
          endereco: string
          nome_remetente: string | null
          smtp_host: string
          smtp_porta: number
          imap_host: string | null
          imap_porta: number
          utilizador: string
          senha_cifrada: string
          chave_id: string
          assinatura: string | null
          estado: string
          estado_msg: string | null
          estado_em: string
          limite_diario: number
          aquecimento: boolean
          aquecer_desde: number
          ligada_em: string
          dia: string | null
          enviados_hoje: number
          ultimo_envio_em: string | null
          created_at: string
          updated_at: string
          imap_ultimo_uid: number | null
          imap_validade: number | null
          imap_lido_em: string | null
        }
        Insert: {
          id?: string
          owner_id?: string
          nome: string
          endereco: string
          nome_remetente?: string | null
          smtp_host: string
          smtp_porta?: number
          imap_host?: string | null
          imap_porta?: number
          utilizador: string
          senha_cifrada: string
          chave_id: string
          assinatura?: string | null
          estado?: string
          estado_msg?: string | null
          estado_em?: string
          limite_diario?: number
          aquecimento?: boolean
          aquecer_desde?: number
          ligada_em?: string
          dia?: string | null
          enviados_hoje?: number
          ultimo_envio_em?: string | null
          created_at?: string
          updated_at?: string
          imap_ultimo_uid?: number | null
          imap_validade?: number | null
          imap_lido_em?: string | null
        }
        Update: {
          id?: string
          owner_id?: string
          nome?: string
          endereco?: string
          nome_remetente?: string | null
          smtp_host?: string
          smtp_porta?: number
          imap_host?: string | null
          imap_porta?: number
          utilizador?: string
          senha_cifrada?: string
          chave_id?: string
          assinatura?: string | null
          estado?: string
          estado_msg?: string | null
          estado_em?: string
          limite_diario?: number
          aquecimento?: boolean
          aquecer_desde?: number
          ligada_em?: string
          dia?: string | null
          enviados_hoje?: number
          ultimo_envio_em?: string | null
          created_at?: string
          updated_at?: string
          imap_ultimo_uid?: number | null
          imap_validade?: number | null
          imap_lido_em?: string | null
        }
        Relationships: []
      }
      email_campanhas: {
        Row: {
          id: string
          owner_id: string
          nome: string
          tipo: string
          estado: string
          assunto_a: string
          assunto_b: string | null
          ab_decidir_aos: number
          assunto_vencedor: string | null
          corpo: string
          variantes: string[]
          lembrete_1: string | null
          lembrete_1_dias: number
          lembrete_2: string | null
          lembrete_2_dias: number
          caixas: string[]
          fuso: string
          so_dias_uteis: boolean
          hora_inicio: number
          hora_fim: number
          incluir_arriscados: boolean
          pixel_abertura: boolean
          link_anexo: string | null
          aprovada_em: string | null
          created_at: string
          updated_at: string
        }
        Insert: {
          id?: string
          owner_id?: string
          nome: string
          tipo?: string
          estado?: string
          assunto_a?: string
          assunto_b?: string | null
          ab_decidir_aos?: number
          assunto_vencedor?: string | null
          corpo?: string
          variantes?: string[]
          lembrete_1?: string | null
          lembrete_1_dias?: number
          lembrete_2?: string | null
          lembrete_2_dias?: number
          caixas?: string[]
          fuso?: string
          so_dias_uteis?: boolean
          hora_inicio?: number
          hora_fim?: number
          incluir_arriscados?: boolean
          pixel_abertura?: boolean
          link_anexo?: string | null
          aprovada_em?: string | null
          created_at?: string
          updated_at?: string
        }
        Update: {
          id?: string
          owner_id?: string
          nome?: string
          tipo?: string
          estado?: string
          assunto_a?: string
          assunto_b?: string | null
          ab_decidir_aos?: number
          assunto_vencedor?: string | null
          corpo?: string
          variantes?: string[]
          lembrete_1?: string | null
          lembrete_1_dias?: number
          lembrete_2?: string | null
          lembrete_2_dias?: number
          caixas?: string[]
          fuso?: string
          so_dias_uteis?: boolean
          hora_inicio?: number
          hora_fim?: number
          incluir_arriscados?: boolean
          pixel_abertura?: boolean
          link_anexo?: string | null
          aprovada_em?: string | null
          created_at?: string
          updated_at?: string
        }
        Relationships: []
      }
      email_destinatarios: {
        Row: {
          id: string
          owner_id: string
          campanha_id: string
          pessoa_id: string | null
          email: string
          nome: string | null
          cargo: string | null
          empresa: string | null
          validade: string
          validade_motivo: string | null
          estado: string
          excluido_motivo: string | null
          caixa_id: string | null
          assunto_variante: string | null
          variante: number
          proximo_em: string | null
          ultimo_envio_em: string | null
          message_id: string | null
          erro: string | null
          respondeu_em: string | null
          interesse: string | null
          created_at: string
          updated_at: string
        }
        Insert: {
          id?: string
          owner_id?: string
          campanha_id: string
          pessoa_id?: string | null
          email: string
          nome?: string | null
          cargo?: string | null
          empresa?: string | null
          validade?: string
          validade_motivo?: string | null
          estado?: string
          excluido_motivo?: string | null
          caixa_id?: string | null
          assunto_variante?: string | null
          variante?: number
          proximo_em?: string | null
          ultimo_envio_em?: string | null
          message_id?: string | null
          erro?: string | null
          respondeu_em?: string | null
          interesse?: string | null
          created_at?: string
          updated_at?: string
        }
        Update: {
          id?: string
          owner_id?: string
          campanha_id?: string
          pessoa_id?: string | null
          email?: string
          nome?: string | null
          cargo?: string | null
          empresa?: string | null
          validade?: string
          validade_motivo?: string | null
          estado?: string
          excluido_motivo?: string | null
          caixa_id?: string | null
          assunto_variante?: string | null
          variante?: number
          proximo_em?: string | null
          ultimo_envio_em?: string | null
          message_id?: string | null
          erro?: string | null
          respondeu_em?: string | null
          interesse?: string | null
          created_at?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "email_destinatarios_campanha_id_fkey"
            columns: ["campanha_id"]
            isOneToOne: false
            referencedRelation: "email_campanhas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "email_destinatarios_caixa_id_fkey"
            columns: ["caixa_id"]
            isOneToOne: false
            referencedRelation: "email_caixas"
            referencedColumns: ["id"]
          },
        ]
      }
      email_mensagens: {
        Row: {
          id: string
          owner_id: string
          caixa_id: string
          destinatario_id: string | null
          sentido: string
          contacto: string
          contacto_nome: string | null
          assunto: string | null
          texto: string | null
          message_id: string | null
          in_reply_to: string | null
          recebida_em: string
          lida: boolean
          tipo: string
          interesse: string | null
          interesse_por: string | null
          business_id: string | null
          created_at: string
          updated_at: string
        }
        Insert: {
          id?: string
          owner_id: string
          caixa_id: string
          destinatario_id?: string | null
          sentido: string
          contacto: string
          contacto_nome?: string | null
          assunto?: string | null
          texto?: string | null
          message_id?: string | null
          in_reply_to?: string | null
          recebida_em?: string
          lida?: boolean
          tipo?: string
          interesse?: string | null
          interesse_por?: string | null
          business_id?: string | null
          created_at?: string
          updated_at?: string
        }
        Update: {
          id?: string
          owner_id?: string
          caixa_id?: string
          destinatario_id?: string | null
          sentido?: string
          contacto?: string
          contacto_nome?: string | null
          assunto?: string | null
          texto?: string | null
          message_id?: string | null
          in_reply_to?: string | null
          recebida_em?: string
          lida?: boolean
          tipo?: string
          interesse?: string | null
          interesse_por?: string | null
          business_id?: string | null
          created_at?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "email_mensagens_destinatario_id_fkey"
            columns: ["destinatario_id"]
            isOneToOne: false
            referencedRelation: "email_destinatarios"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "email_mensagens_caixa_id_fkey"
            columns: ["caixa_id"]
            isOneToOne: false
            referencedRelation: "email_caixas"
            referencedColumns: ["id"]
          },
        ]
      }
      email_respostas: {
        Row: {
          id: string
          owner_id: string
          caixa_id: string
          mensagem_id: string | null
          para: string
          assunto: string
          texto: string
          in_reply_to: string | null
          estado: string
          erro: string | null
          enviada_em: string | null
          created_at: string
          updated_at: string
        }
        Insert: {
          id?: string
          owner_id?: string
          caixa_id: string
          mensagem_id?: string | null
          para: string
          assunto: string
          texto: string
          in_reply_to?: string | null
          estado?: string
          erro?: string | null
          enviada_em?: string | null
          created_at?: string
          updated_at?: string
        }
        Update: {
          id?: string
          owner_id?: string
          caixa_id?: string
          mensagem_id?: string | null
          para?: string
          assunto?: string
          texto?: string
          in_reply_to?: string | null
          estado?: string
          erro?: string | null
          enviada_em?: string | null
          created_at?: string
          updated_at?: string
        }
        Relationships: []
      }
      email_envios: {
        Row: {
          id: string
          owner_id: string
          destinatario_id: string
          caixa_id: string | null
          passo: number
          message_id: string | null
          ok: boolean
          devolvido: boolean
          erro: string | null
          enviado_em: string
        }
        Insert: {
          id?: string
          owner_id: string
          destinatario_id: string
          caixa_id?: string | null
          passo: number
          message_id?: string | null
          ok: boolean
          devolvido?: boolean
          erro?: string | null
          enviado_em?: string
        }
        Update: {
          id?: string
          owner_id?: string
          destinatario_id?: string
          caixa_id?: string | null
          passo?: number
          message_id?: string | null
          ok?: boolean
          devolvido?: boolean
          erro?: string | null
          enviado_em?: string
        }
        Relationships: []
      }
      linkedin_contas: {
        Row: {
          id: string
          owner_id: string
          nome: string
          cookie_cifrado: string
          chave_id: string
          estado: string
          estado_msg: string | null
          estado_em: string
          teto_empresas_dia: number
          teto_paginas_dia: number
          dia: string | null
          empresas_hoje: number
          paginas_hoje: number
          ultima_leitura_em: string | null
          created_at: string
          updated_at: string
        }
        Insert: {
          id?: string
          owner_id?: string
          nome: string
          cookie_cifrado: string
          chave_id: string
          estado?: string
          estado_msg?: string | null
          estado_em?: string
          teto_empresas_dia?: number
          teto_paginas_dia?: number
          dia?: string | null
          empresas_hoje?: number
          paginas_hoje?: number
          ultima_leitura_em?: string | null
          created_at?: string
          updated_at?: string
        }
        Update: {
          id?: string
          owner_id?: string
          nome?: string
          cookie_cifrado?: string
          chave_id?: string
          estado?: string
          estado_msg?: string | null
          estado_em?: string
          teto_empresas_dia?: number
          teto_paginas_dia?: number
          dia?: string | null
          empresas_hoje?: number
          paginas_hoje?: number
          ultima_leitura_em?: string | null
          created_at?: string
          updated_at?: string
        }
        Relationships: []
      }
      linkedin_pedidos: {
        Row: {
          id: string
          owner_id: string
          conta_id: string
          slug: string
          maximo: number
          palavras: string[]
          estado: string
          empresa_id: string | null
          resultado: Json | null
          erro: string | null
          pedido_em: string
          inicio_em: string | null
          fim_em: string | null
          created_at: string
          updated_at: string
        }
        Insert: {
          id?: string
          owner_id?: string
          conta_id: string
          slug: string
          maximo?: number
          palavras?: string[]
          estado?: string
          empresa_id?: string | null
          resultado?: Json | null
          erro?: string | null
          pedido_em?: string
          inicio_em?: string | null
          fim_em?: string | null
          created_at?: string
          updated_at?: string
        }
        Update: {
          id?: string
          owner_id?: string
          conta_id?: string
          slug?: string
          maximo?: number
          palavras?: string[]
          estado?: string
          empresa_id?: string | null
          resultado?: Json | null
          erro?: string | null
          pedido_em?: string
          inicio_em?: string | null
          fim_em?: string | null
          created_at?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "linkedin_pedidos_conta_id_fkey"
            columns: ["conta_id"]
            isOneToOne: false
            referencedRelation: "linkedin_contas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "linkedin_pedidos_empresa_id_fkey"
            columns: ["empresa_id"]
            isOneToOne: false
            referencedRelation: "linkedin_empresas"
            referencedColumns: ["id"]
          },
        ]
      }
      linkedin_logins: {
        Row: {
          id: string
          owner_id: string
          nome: string
          email: string
          senha_cifrada: string | null
          chave_id: string
          estado: string
          codigo_tipo: string | null
          codigo: string | null
          mensagem: string | null
          expira_em: string
          created_at: string
          updated_at: string
        }
        Insert: {
          id?: string
          owner_id?: string
          nome: string
          email: string
          senha_cifrada?: string | null
          chave_id: string
          estado?: string
          codigo_tipo?: string | null
          codigo?: string | null
          mensagem?: string | null
          expira_em?: string
          created_at?: string
          updated_at?: string
        }
        Update: {
          id?: string
          owner_id?: string
          nome?: string
          email?: string
          senha_cifrada?: string | null
          chave_id?: string
          estado?: string
          codigo_tipo?: string | null
          codigo?: string | null
          mensagem?: string | null
          expira_em?: string
          created_at?: string
          updated_at?: string
        }
        Relationships: []
      }
      linkedin_empresas: {
        Row: {
          id: string
          owner_id: string
          slug: string
          nome: string
          site: string | null
          dominio: string | null
          guardada_em: string
          created_at: string
          updated_at: string
          emails_do_site: string[]
          telefone: string | null
          formato: string | null
          formato_fonte: string | null
          mx: string | null
          aceita_tudo: boolean | null
          site_lido_em: string | null
        }
        Insert: {
          id?: string
          owner_id?: string
          slug: string
          nome: string
          site?: string | null
          dominio?: string | null
          guardada_em?: string
          created_at?: string
          updated_at?: string
          emails_do_site?: string[]
          telefone?: string | null
          formato?: string | null
          formato_fonte?: string | null
          mx?: string | null
          aceita_tudo?: boolean | null
          site_lido_em?: string | null
        }
        Update: {
          id?: string
          owner_id?: string
          slug?: string
          nome?: string
          site?: string | null
          dominio?: string | null
          guardada_em?: string
          created_at?: string
          updated_at?: string
          emails_do_site?: string[]
          telefone?: string | null
          formato?: string | null
          formato_fonte?: string | null
          mx?: string | null
          aceita_tudo?: boolean | null
          site_lido_em?: string | null
        }
        Relationships: []
      }
      linkedin_pessoas: {
        Row: {
          id: string
          owner_id: string
          empresa_id: string
          perfil: string
          nome: string
          cargo: string | null
          local: string | null
          foto_url: string | null
          vista_em: string
          created_at: string
          updated_at: string
          email: string | null
          email_estado: string
          email_candidatos: string[]
          email_motivo: string | null
          email_verificado_em: string | null
          email_tentativas: number
          nivel: string | null
          area: string | null
          nota: number | null
          qualificada_em: string | null
        }
        Insert: {
          id?: string
          owner_id?: string
          empresa_id: string
          perfil: string
          nome: string
          cargo?: string | null
          local?: string | null
          foto_url?: string | null
          vista_em?: string
          created_at?: string
          updated_at?: string
          email?: string | null
          email_estado?: string
          email_candidatos?: string[]
          email_motivo?: string | null
          email_verificado_em?: string | null
          email_tentativas?: number
          nivel?: string | null
          area?: string | null
          nota?: number | null
          qualificada_em?: string | null
        }
        Update: {
          id?: string
          owner_id?: string
          empresa_id?: string
          perfil?: string
          nome?: string
          cargo?: string | null
          local?: string | null
          foto_url?: string | null
          vista_em?: string
          created_at?: string
          updated_at?: string
          email?: string | null
          email_estado?: string
          email_candidatos?: string[]
          email_motivo?: string | null
          email_verificado_em?: string | null
          email_tentativas?: number
          nivel?: string | null
          area?: string | null
          nota?: number | null
          qualificada_em?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "linkedin_pessoas_empresa_id_fkey"
            columns: ["empresa_id"]
            isOneToOne: false
            referencedRelation: "linkedin_empresas"
            referencedColumns: ["id"]
          },
        ]
      }
      cnpj_fichas: {
        Row: {
          id: string
          owner_id: string
          cnpj: string
          dados: Json
          situacao: string | null
          pedida_em: string
          created_at: string
          updated_at: string
        }
        Insert: {
          id?: string
          owner_id?: string
          cnpj: string
          dados: Json
          situacao?: string | null
          pedida_em?: string
          created_at?: string
          updated_at?: string
        }
        Update: {
          dados?: Json
          situacao?: string | null
          pedida_em?: string
          updated_at?: string
        }
        Relationships: []
      }
      cnpj_importacoes: {
        Row: {
          id: string
          owner_id: string
          pasta: string
          estado: 'a_correr' | 'concluida' | 'substituida' | 'falhou'
          fase: string | null
          linhas: number
          avisos: Json
          erro: string | null
          iniciada_em: string
          atualizada_em: string
          concluida_em: string | null
        }
        Insert: never
        Update: never
        Relationships: []
      }
      cnpj_empresas: {
        Row: {
          owner_id: string
          importacao_id: string
          cnpj: string
          nome: string
          cnae: string
          segmento: string | null
          uf: string
          municipio: string
          bairro: string | null
          cep: string | null
          endereco: string | null
          telefone: string | null
          celular: boolean
          email: string | null
          porte: string | null
          mei: boolean
          simples: boolean
          aberta_em: string | null
          capital_cents: number | null
        }
        Insert: never
        Update: never
        Relationships: []
      }
      agenda_config: {
        Row: {
          owner_id: string
          slug: string
          ativa: boolean
          modo: 'aprovacao' | 'automatico'
          titulo: string
          duracao_min: number
          intervalo_min: number
          antecedencia_horas: number
          dias_a_frente: number
          fuso: string
          dias: number[]
          inicio: string
          fim: string
          google_email: string | null
          ligada_em: string | null
          erro: string | null
          chave_hash: string | null
          updated_at: string
        }
        Insert: {
          owner_id?: string
          slug?: string
          ativa?: boolean
          modo?: 'aprovacao' | 'automatico'
          titulo?: string
          duracao_min?: number
          intervalo_min?: number
          antecedencia_horas?: number
          dias_a_frente?: number
          fuso?: string
          dias?: number[]
          inicio?: string
          fim?: string
          google_email?: string | null
          ligada_em?: string | null
          erro?: string | null
          chave_hash?: string | null
          updated_at?: string
        }
        Update: {
          slug?: string
          ativa?: boolean
          modo?: 'aprovacao' | 'automatico'
          titulo?: string
          duracao_min?: number
          intervalo_min?: number
          antecedencia_horas?: number
          dias_a_frente?: number
          fuso?: string
          dias?: number[]
          inicio?: string
          fim?: string
          google_email?: string | null
          ligada_em?: string | null
          erro?: string | null
          chave_hash?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      reunioes: {
        Row: {
          id: string
          owner_id: string
          codigo: string
          nome: string
          email: string
          telefone: string | null
          negocio: string | null
          assunto: string | null
          origem: 'site' | 'whatsapp' | 'instagram' | 'painel'
          inicio: string
          fim: string
          fuso_cliente: string | null
          estado: 'pendente' | 'confirmada' | 'recusada' | 'cancelada'
          google_evento_id: string | null
          meet_link: string | null
          erro: string | null
          decidida_em: string | null
          created_at: string
        }
        Insert: {
          id?: string
          owner_id: string
          codigo?: string
          nome?: string
          email?: string
          telefone?: string | null
          negocio?: string | null
          assunto?: string | null
          origem?: 'site' | 'whatsapp' | 'instagram' | 'painel'
          inicio?: string
          fim?: string
          fuso_cliente?: string | null
          estado?: 'pendente' | 'confirmada' | 'recusada' | 'cancelada'
          google_evento_id?: string | null
          meet_link?: string | null
          erro?: string | null
          decidida_em?: string | null
        }
        Update: {
          codigo?: string
          nome?: string
          email?: string
          telefone?: string | null
          negocio?: string | null
          assunto?: string | null
          origem?: 'site' | 'whatsapp' | 'instagram' | 'painel'
          inicio?: string
          fim?: string
          fuso_cliente?: string | null
          estado?: 'pendente' | 'confirmada' | 'recusada' | 'cancelada'
          google_evento_id?: string | null
          meet_link?: string | null
          erro?: string | null
          decidida_em?: string | null
        }
        Relationships: []
      }
      instagram_prospetos: {
        Row: {
          id: string
          owner_id: string
          utilizador: string
          ramo: string | null
          cidade: string | null
          pais: 'PT' | 'BR' | null
          leitura: 'por_ler' | 'lido' | 'nao_profissional' | 'erro'
          erro: string | null
          lido_em: string | null
          nome: string | null
          bio: string | null
          website: string | null
          site: 'nenhum' | 'agregador' | 'whatsapp' | 'rede' | 'site' | null
          seguidores: number | null
          publicacoes: number | null
          ultima_publicacao: string | null
          foto: string | null
          legendas: Json
          nota: number | null
          profissao: string | null
          profissao_confere: boolean | null
          mensagem: string | null
          estado: 'por_contactar' | 'enviado' | 'respondeu' | 'descartado'
          enviado_em: string | null
          respondeu_em: string | null
          igsid: string | null
          created_at: string
          updated_at: string
        }
        Insert: {
          id?: string
          owner_id?: string
          utilizador: string
          ramo?: string | null
          cidade?: string | null
          pais?: 'PT' | 'BR' | null
          leitura?: 'por_ler' | 'lido' | 'nao_profissional' | 'erro'
          erro?: string | null
          lido_em?: string | null
          nome?: string | null
          bio?: string | null
          website?: string | null
          site?: 'nenhum' | 'agregador' | 'whatsapp' | 'rede' | 'site' | null
          seguidores?: number | null
          publicacoes?: number | null
          ultima_publicacao?: string | null
          foto?: string | null
          legendas?: Json
          nota?: number | null
          profissao?: string | null
          profissao_confere?: boolean | null
          mensagem?: string | null
          estado?: 'por_contactar' | 'enviado' | 'respondeu' | 'descartado'
          enviado_em?: string | null
          respondeu_em?: string | null
          igsid?: string | null
          updated_at?: string
        }
        Update: {
          ramo?: string | null
          cidade?: string | null
          pais?: 'PT' | 'BR' | null
          leitura?: 'por_ler' | 'lido' | 'nao_profissional' | 'erro'
          erro?: string | null
          lido_em?: string | null
          nome?: string | null
          bio?: string | null
          website?: string | null
          site?: 'nenhum' | 'agregador' | 'whatsapp' | 'rede' | 'site' | null
          seguidores?: number | null
          publicacoes?: number | null
          ultima_publicacao?: string | null
          foto?: string | null
          legendas?: Json
          nota?: number | null
          profissao?: string | null
          profissao_confere?: boolean | null
          mensagem?: string | null
          estado?: 'por_contactar' | 'enviado' | 'respondeu' | 'descartado'
          enviado_em?: string | null
          respondeu_em?: string | null
          igsid?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      instagram_conversas: {
        Row: {
          id: string
          owner_id: string
          conta_id: string
          igsid: string
          robo_ativo: boolean
          humano_desde: string | null
          respostas_robo: number
          quente: boolean
          quente_em: string | null
          motivo: string | null
          link_enviado_em: string | null
          a_responder_desde: string | null
          contexto_desde: string | null
          created_at: string
          updated_at: string
        }
        Insert: {
          id?: string
          owner_id: string
          conta_id: string
          igsid: string
          robo_ativo?: boolean
          humano_desde?: string | null
          respostas_robo?: number
          contexto_desde?: string | null
          updated_at?: string
        }
        Update: {
          robo_ativo?: boolean
          humano_desde?: string | null
          respostas_robo?: number
          contexto_desde?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      propostas: {
        Row: {
          id: string
          owner_id: string
          codigo: string
          numero: string | null
          nome: string | null
          negocio: string
          pais: string
          plano: string
          preco: number | null
          ramo: string
          ideias: string | null
          valida_ate: string
          estado: 'rascunho' | 'criada' | 'enviada' | 'vista' | 'aceite'
          enviada_em: string | null
          vista_em: string | null
          aceite_em: string | null
          created_at: string
          linhas: Json | null
          desconto: number | null
          mensal: number | null
          para_o_bruno: string | null
          origem: 'painel' | 'robo'
        }
        Insert: {
          id?: string
          owner_id?: string
          codigo: string
          numero?: string | null
          nome?: string | null
          negocio: string
          pais?: string
          plano: string
          preco?: number | null
          ramo?: string
          ideias?: string | null
          valida_ate?: string
          estado?: 'rascunho' | 'criada' | 'enviada' | 'vista' | 'aceite'
          enviada_em?: string | null
          linhas?: Json | null
          desconto?: number | null
          mensal?: number | null
          para_o_bruno?: string | null
          origem?: 'painel' | 'robo'
        }
        Update: {
          estado?: 'rascunho' | 'criada' | 'enviada' | 'vista' | 'aceite'
          enviada_em?: string | null
          nome?: string | null
          negocio?: string
          preco?: number | null
          ideias?: string | null
          valida_ate?: string
          linhas?: Json | null
          desconto?: number | null
          mensal?: number | null
          para_o_bruno?: string | null
        }
        Relationships: []
      }
      whatsapp_robo: {
        Row: {
          owner_id: string
          ativo: boolean
          modelo: string
          responder_a: string
          sobre: string
          objetivo: string
          regras: string
          avisar_numero: string | null
          hora_inicio: number
          hora_fim: number
          max_respostas: number
          seguimento: boolean
          seguimento_horas: number
          dias_indicacao: number
          texto_indicacao: string
          orcamento_precos: Json
          orcamento_automatico: boolean
          orcamento_desconto: number
          orcamento_teto_pt: number
          orcamento_teto_br: number
          funil: 'atual' | 'novo'
          modelo_primeiro: boolean
          updated_at: string
        }
        Insert: {
          owner_id?: string
          ativo?: boolean
          modelo?: string
          responder_a?: string
          sobre?: string
          objetivo?: string
          regras?: string
          avisar_numero?: string | null
          hora_inicio?: number
          hora_fim?: number
          max_respostas?: number
          seguimento?: boolean
          seguimento_horas?: number
          dias_indicacao?: number
          texto_indicacao?: string
          orcamento_precos?: Json
          orcamento_automatico?: boolean
          orcamento_desconto?: number
          orcamento_teto_pt?: number
          orcamento_teto_br?: number
          funil?: 'atual' | 'novo'
          modelo_primeiro?: boolean
          updated_at?: string
        }
        Update: {
          owner_id?: string
          ativo?: boolean
          modelo?: string
          responder_a?: string
          sobre?: string
          objetivo?: string
          regras?: string
          avisar_numero?: string | null
          hora_inicio?: number
          hora_fim?: number
          max_respostas?: number
          seguimento?: boolean
          seguimento_horas?: number
          dias_indicacao?: number
          texto_indicacao?: string
          orcamento_precos?: Json
          orcamento_automatico?: boolean
          orcamento_desconto?: number
          orcamento_teto_pt?: number
          orcamento_teto_br?: number
          funil?: 'atual' | 'novo'
          modelo_primeiro?: boolean
          updated_at?: string
        }
        Relationships: []
      }
      whatsapp_conversas: {
        Row: {
          id: string
          owner_id: string
          numero: string
          chip_id: string | null
          business_id: string | null
          pedido_id: string | null
          entregue_em: string | null
          indicacao_em: string | null
          indicacao_feita_em: string | null
          robo_ativo: boolean
          humano_desde: string | null
          devolvido_em: string | null
          responder_em: string | null
          a_responder_desde: string | null
          respostas_robo: number
          quente: boolean
          quente_em: string | null
          motivo: string | null
          seguimento_em: string | null
          seguimento_feito: boolean
          ultima_entrada_em: string | null
          ultima_saida_em: string | null
          created_at: string
          updated_at: string
          teste: boolean
          contexto_desde: string | null
          etapa: string
          etapa_em: string | null
          nome: string | null
          notas: string | null
          maps_procurado_em: string | null
          maps_procura: Json | null
        }
        Insert: {
          id?: string
          owner_id: string
          numero: string
          chip_id?: string | null
          business_id?: string | null
          robo_ativo?: boolean
          humano_desde?: string | null
          devolvido_em?: string | null
          responder_em?: string | null
          a_responder_desde?: string | null
          respostas_robo?: number
          quente?: boolean
          quente_em?: string | null
          motivo?: string | null
          seguimento_em?: string | null
          seguimento_feito?: boolean
          ultima_entrada_em?: string | null
          ultima_saida_em?: string | null
          created_at?: string
          updated_at?: string
          teste?: boolean
          contexto_desde?: string | null
          etapa?: string
          etapa_em?: string | null
          nome?: string | null
          notas?: string | null
          maps_procurado_em?: string | null
          maps_procura?: Json | null
        }
        Update: {
          entregue_em?: string | null
          indicacao_em?: string | null
          indicacao_feita_em?: string | null
          id?: string
          owner_id?: string
          numero?: string
          chip_id?: string | null
          business_id?: string | null
          robo_ativo?: boolean
          humano_desde?: string | null
          devolvido_em?: string | null
          responder_em?: string | null
          a_responder_desde?: string | null
          respostas_robo?: number
          quente?: boolean
          quente_em?: string | null
          motivo?: string | null
          seguimento_em?: string | null
          seguimento_feito?: boolean
          ultima_entrada_em?: string | null
          ultima_saida_em?: string | null
          created_at?: string
          updated_at?: string
          teste?: boolean
          contexto_desde?: string | null
          etapa?: string
          etapa_em?: string | null
          nome?: string | null
          notas?: string | null
          maps_procurado_em?: string | null
          maps_procura?: Json | null
        }
        Relationships: []
      }
      emails_enviados: {
        Row: {
          id: string
          owner_id: string
          business_id: string | null
          para: string
          assunto: string
          corpo: string
          campanha: string | null
          estado: string
          resend_id: string | null
          enviado_em: string
          entregue_em: string | null
          aberto_em: string | null
          respondeu_em: string | null
          erro: string | null
        }
        Insert: {
          id?: string
          owner_id?: string
          business_id?: string | null
          para: string
          assunto: string
          corpo: string
          campanha?: string | null
          estado?: string
          resend_id?: string | null
          enviado_em?: string
          entregue_em?: string | null
          aberto_em?: string | null
          respondeu_em?: string | null
          erro?: string | null
        }
        Update: {
          id?: string
          owner_id?: string
          business_id?: string | null
          para?: string
          assunto?: string
          corpo?: string
          campanha?: string | null
          estado?: string
          resend_id?: string | null
          enviado_em?: string
          entregue_em?: string | null
          aberto_em?: string | null
          respondeu_em?: string | null
          erro?: string | null
        }
        Relationships: []
      }
      pedidos: {
        Row: {
          id: string;
          owner_id: string;
          negocio: string;
          contacto: string;
          pedido: string;
          ramo: string | null;
          prazo: string | null;
          estado: string;
          notas: string | null;
          origem: string;
          business_id: string | null;
          aviso: string | null;
          aviso_em: string | null;
          aviso_detalhe: string | null;
          whatsapp_em: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          owner_id: string;
          negocio: string;
          contacto: string;
          pedido: string;
          ramo?: string | null;
          prazo?: string | null;
          estado?: string;
          notas?: string | null;
          origem?: string;
          business_id?: string | null;
          aviso?: string | null;
          aviso_em?: string | null;
          aviso_detalhe?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          owner_id?: string;
          negocio?: string;
          contacto?: string;
          pedido?: string;
          ramo?: string | null;
          prazo?: string | null;
          estado?: string;
          notas?: string | null;
          origem?: string;
          business_id?: string | null;
          aviso?: string | null;
          aviso_em?: string | null;
          aviso_detalhe?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      support_requests: {
        Row: {
          business_id: string;
          closed_at: string | null;
          created_at: string;
          details: string | null;
          due_at: string;
          id: string;
          origin: string;
          owner_id: string;
          service_slug: string | null;
          title: string;
          updated_at: string;
        };
        Insert: {
          business_id: string;
          closed_at?: string | null;
          created_at?: string;
          details?: string | null;
          due_at: string;
          id?: string;
          origin?: string;
          owner_id?: string;
          service_slug?: string | null;
          title: string;
          updated_at?: string;
        };
        Update: {
          business_id?: string;
          closed_at?: string | null;
          created_at?: string;
          details?: string | null;
          due_at?: string;
          id?: string;
          origin?: string;
          owner_id?: string;
          service_slug?: string | null;
          title?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "support_requests_business_id_fkey";
            columns: ["business_id"];
            isOneToOne: false;
            referencedRelation: "businesses";
            referencedColumns: ["id"];
          },
        ];
      };
      client_payments: {
        Row: {
          amount_cents: number;
          business_id: string;
          created_at: string;
          currency: string;
          id: string;
          note: string | null;
          owner_id: string;
          paid_at: string | null;
          period: string;
          status: string;
          updated_at: string;
        };
        Insert: {
          amount_cents: number;
          business_id: string;
          created_at?: string;
          currency?: string;
          id?: string;
          note?: string | null;
          owner_id?: string;
          paid_at?: string | null;
          period: string;
          status: string;
          updated_at?: string;
        };
        Update: {
          amount_cents?: number;
          business_id?: string;
          created_at?: string;
          currency?: string;
          id?: string;
          note?: string | null;
          owner_id?: string;
          paid_at?: string | null;
          period?: string;
          status?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "client_payments_business_id_fkey";
            columns: ["business_id"];
            isOneToOne: false;
            referencedRelation: "businesses";
            referencedColumns: ["id"];
          },
        ];
      };
    };
    Views: {
      monthly_site_report: {
        Row: {
          owner_id: string | null
          site_id: string | null
          business_id: string | null
          business_name: string | null
          public_code: string | null
          template: Database["public"]["Enums"]["site_template"] | null
          month: string | null
          visits: number | null
          unique_visitors: number | null
          sessions: number | null
          clicks: number | null
          whatsapp_clicks: number | null
          phone_clicks: number | null
          menu_item_clicks: number | null
          directions_clicks: number | null
          click_through_rate: number | null
        };
        Relationships: [];
      };
      businesses_with_stage: {
        Row: {
          id: string
          owner_id: string
          region_id: string | null
          google_place_id: string
          name: string
          business_category: string
          google_types: string[]
          is_food_service: boolean | null
          formatted_address: string | null
          street: string | null
          street_number: string | null
          postal_code: string | null
          locality: string | null
          admin_area: string | null
          country_code: string
          latitude: number | null
          longitude: number | null
          phone_raw: string | null
          phone_e164: string | null
          phone_country_code: string | null
          phone_country: string | null
          website_url: string | null
          has_website: boolean | null
          social_links: Json
          has_social: boolean | null
          rating: number | null
          reviews_count: number | null
          price_level: number | null
          business_status: string | null
          opening_hours: Json | null
          score: number
          score_breakdown: Json
          score_version: number
          score_calculated_at: string | null
          google_raw: Json
          google_fetched_at: string
          details_fetched_at: string | null
          is_archived: boolean
          internal_notes: string | null
          first_seen_at: string
          last_synced_at: string
          created_at: string
          updated_at: string
          website_host: string | null
          website_kind: Database["public"]["Enums"]["website_kind"] | null
          stage: Database["public"]["Enums"]["deal_stage"]
          next_action_at: string | null
          deal_notes: string | null
          has_site: boolean | null
          has_live_site: boolean | null
          email: string | null
          email_origem: string | null
          email_visto_em: string | null
          estado_do_contacto: string | null
          falado_em: string | null
          emailado_em: string | null
        };
        Relationships: [];
      };
      region_prospects: {
        Row: {
          owner_id: string | null
          region_id: string | null
          label: string | null
          business_category: string | null
          country_code: string | null
          locality: string | null
          last_searched_at: string | null
          search_count: number | null
          businesses: number | null
          prospects: number | null
          without_site: number | null
          social_only: number | null
        };
        Relationships: [];
      };
    };
    Functions: {
      whatsapp_robo_maps_preparar: {
        Args: { p_token: string; p_conversa: string; p_termo: string; p_procura: string };
        Returns: { pode: boolean; gratis: boolean; candidatos: Json; anterior: Json | null }[];
      };
      whatsapp_robo_maps_reservar: {
        Args: { p_token: string; p_conversa: string; p_procura: string };
        Returns: boolean;
      };
      whatsapp_robo_maps_gravar: {
        Args: {
          p_token: string;
          p_conversa: string;
          p_registo: Json;
          p_business?: string | null;
          p_negocio?: Json | null;
        };
        Returns: string | null;
      };
      whatsapp_robo_exemplo: {
        Args: {
          p_token: string;
          p_conversa: string;
          p_segmento: string;
          p_nome: string;
          p_cidade?: string | null;
        };
        Returns: { exemplo_id: string; codigo: string; negocio: Json | null }[];
      };
      whatsapp_robo_gravar_site: {
        Args: {
          p_token: string;
          p_exemplo: string;
          p_template: string;
          p_titulo: string;
          p_conteudo: Json;
          p_tema: Json;
          p_saudacao?: string | null;
        };
        Returns: boolean;
      };
      exemplo_publico: {
        Args: { p_codigo: string; p_contar?: boolean };
        Returns: {
          segmento: string;
          nome: string;
          cidade: string | null;
          pais: string;
          site_codigo: string | null;
          site_montado: boolean;
          site_conteudo: Json | null;
        }[];
      };
      exemplo_publico_v2: {
        Args: { p_codigo: string; p_contar?: boolean };
        Returns: {
          segmento: string;
          nome: string;
          cidade: string | null;
          pais: string;
          site_codigo: string | null;
          site_montado: boolean;
          site_conteudo: Json | null;
        }[];
      };
      whatsapp_robo_fotos: {
        Args: { p_token: string; p_exemplo: string };
        Returns: {
          nome: string;
          autor: string | null;
          autor_url: string | null;
          uri: string | null;
          restam: number;
        }[];
      };
      whatsapp_robo_fotos_gravar: {
        Args: { p_token: string; p_exemplo: string; p_fotos: Json };
        Returns: number;
      };
      instagram_webhook_token: {
        Args: Record<PropertyKey, never>;
        Returns: string;
      };
      instagram_verificar: {
        Args: { p_token: string };
        Returns: boolean;
      };
      instagram_guardar_conta: {
        Args: { p_ig_id: string; p_username: string; p_business_id: string; p_token: string };
        Returns: string;
      };
      instagram_desligar_conta: {
        Args: { p_conta: string };
        Returns: undefined;
      };
      instagram_receber: {
        Args: { p_token: string; p_eventos: Json };
        Returns: Json;
      };
      instagram_destino_whatsapp: {
        Args: Record<PropertyKey, never>;
        Returns: { numero: string; texto: string }[];
      };
      proposta_publica: {
        Args: { p_codigo: string; p_marcar?: boolean };
        Returns: {
          codigo: string;
          nome: string | null;
          negocio: string;
          pais: string;
          plano: string;
          preco: number | null;
          ramo: string;
          ideias: string | null;
          valida_ate: string;
          aceite: boolean;
          linhas: Json | null;
          desconto: number | null;
          mensal: number | null;
        }[];
      };
      whatsapp_robo_orcamento_regras: {
        Args: { p_token: string; p_conversa: string };
        Returns: {
          pais: string;
          precos: Json;
          automatico: boolean;
          desconto: number;
          teto: number;
          ja_teve_desconto: boolean;
          negocio: string | null;
          nome: string | null;
          ramo: string | null;
        }[];
      };
      whatsapp_robo_gravar_orcamento: {
        Args: {
          p_token: string;
          p_conversa: string;
          p_codigo: string;
          p_negocio: string;
          p_nome: string;
          p_ramo: string;
          p_linhas: Json;
          p_preco: number;
          p_desconto: number;
          p_mensal: number;
          p_para_o_bruno: string;
          p_enviar?: boolean;
        };
        Returns: string | null;
      };
      proposta_aceitar: {
        Args: { p_codigo: string };
        Returns: {
          negocio: string;
          numero: string | null;
          plano: string;
          avisar_numero: string | null;
          instancia: string | null;
          primeira: boolean;
        }[];
      };
      whatsapp_reclamar_indicacoes: {
        Args: { p_token: string };
        Returns: { conversa_id: string; numero: string; instancia: string; texto: string }[];
      };
      whatsapp_indicacao_resultado: {
        Args: {
          p_token: string;
          p_conversa: string;
          p_ok: boolean;
          p_mensagem_id: string | null;
          p_texto: string;
        };
        Returns: undefined;
      };
      whatsapp_abrir_pelo_site: {
        Args: { p_pedido: string; p_numero: string };
        Returns: string;
      };
      instagram_reclamar_robo: {
        Args: { p_chave: string; p_mensagem: string };
        Returns: Json;
      };
      instagram_robo_resultado: {
        Args: {
          p_chave: string;
          p_conversa: string;
          p_enviou: boolean;
          p_quente: boolean;
          p_humano: boolean;
          p_sair: boolean;
          p_motivo: string;
          p_link: boolean;
        };
        Returns: {
          avisar: boolean;
          avisar_numero: string | null;
          instancia: string | null;
          username: string | null;
        }[];
      };
      instagram_definir_chave: {
        Args: { p_chave: string };
        Returns: undefined;
      };
      instagram_sem_utilizador: {
        Args: { p_chave: string; p_mensagens: string[] };
        Returns: { conta_id: string; igsid: string }[];
      };
      instagram_ligar_utilizador: {
        Args: { p_chave: string; p_conta: string; p_igsid: string; p_username: string };
        Returns: boolean;
      };
      agenda_definir_chave: {
        Args: { p_chave: string };
        Returns: undefined;
      };
      agenda_guardar_ligacao: {
        Args: { p_refresh: string; p_email: string };
        Returns: undefined;
      };
      agenda_desligar: {
        Args: Record<PropertyKey, never>;
        Returns: undefined;
      };
      agenda_publica: {
        Args: { p_slug: string };
        Returns: Json;
      };
      agenda_token: {
        Args: { p_chave: string; p_owner: string };
        Returns: string | null;
      };
      agenda_pedir: {
        Args: {
          p_chave: string;
          p_owner: string;
          p_inicio: string;
          p_fim: string;
          p_nome: string;
          p_email: string;
          p_telefone: string;
          p_negocio: string;
          p_assunto: string;
          p_origem: string;
          p_fuso: string;
        };
        Returns: {
          id: string;
          codigo: string;
          modo: string;
          avisar_numero: string | null;
          instancia: string | null;
        }[];
      };
      agenda_registar_evento: {
        Args: {
          p_chave: string;
          p_owner: string;
          p_reuniao: string;
          p_evento: string | null;
          p_meet: string | null;
          p_erro: string | null;
        };
        Returns: undefined;
      };
      linkedin_robo_gerar_token: { Args: Record<string, never>; Returns: string };
      linkedin_estado_do_robo: { Args: Record<string, never>; Returns: Json };
      linkedin_chave_do_robo: { Args: { p_token: string }; Returns: Json };
      linkedin_ligar_conta_pela_extensao: {
        Args: { p_token: string; p_nome: string; p_cookie_cifrado: string; p_chave_id: string };
        Returns: string;
      };
      linkedin_gerar_token: { Args: { p_aceito_o_risco: boolean }; Returns: string };
      linkedin_apagar_token: { Args: Record<string, never>; Returns: undefined };
      linkedin_estado_do_token: { Args: Record<string, never>; Returns: Json };
      linkedin_guardar: {
        Args: { p_token: string; p_empresa: Json; p_pessoas: Json };
        Returns: Json;
      };
      cnpj_gerar_token: { Args: Record<string, never>; Returns: string };
      cnpj_tem_token: { Args: Record<string, never>; Returns: boolean };
      cnpj_espaco: { Args: Record<string, never>; Returns: Json };
      agenda_reuniao_publica: {
        Args: { p_codigo: string };
        Returns: {
          titulo: string;
          nome: string;
          inicio: string;
          fim: string;
          estado: string;
          meet_link: string | null;
          fuso: string;
        }[];
      };
      instagram_token: {
        Args: { p_chave: string; p_conta: string };
        Returns: { ig_id: string; token: string }[];
      };
      instagram_registar_saida: {
        Args: {
          p_chave: string;
          p_conta: string;
          p_evento_id: string;
          p_tipo: string;
          p_igsid: string;
          p_texto: string;
          p_origem: string;
        };
        Returns: undefined;
      };
      instagram_marcar_respondido: {
        Args: { p_chave: string; p_mensagem: string };
        Returns: undefined;
      };
      instagram_contexto: {
        Args: { p_chave: string; p_mensagem: string };
        Returns: Json;
      };
      instagram_reservar: {
        Args: { p_chave: string; p_gatilho: string; p_mensagem: string };
        Returns: string | null;
      };
      instagram_fechar: {
        Args: { p_chave: string; p_envio: string; p_ok: boolean; p_erro: string };
        Returns: undefined;
      };
      whatsapp_acordar: {
        Args: { p_token: string };
        Returns: undefined;
      };
      whatsapp_reclamar_robo: {
        Args: { p_token: string };
        Returns: {
          conversa_id: string;
          numero: string;
          instancia: string;
          pais: string;
          tipo: string;
          contexto: Json;
        }[];
      };
      whatsapp_robo_resultado: {
        Args: {
          p_token: string;
          p_conversa: string;
          p_tipo: string;
          p_texto?: string | null;
          p_mensagem_id?: string | null;
          p_quente?: boolean;
          p_humano?: boolean;
          p_sair?: boolean;
          p_motivo?: string | null;
          p_partes?: Json | null;
        };
        Returns: {
          avisar: boolean;
          avisar_numero: string | null;
          instancia: string | null;
          numero: string;
          nome: string | null;
        }[];
      };
      whatsapp_reclamar: {
        Args: { p_token: string };
        Returns: {
          envio_id: string;
          instancia: string;
          numero: string;
          texto: string;
          aquecimento: boolean;
        }[];
      };
      whatsapp_resultado: {
        Args: {
          p_token: string;
          p_envio: string;
          p_ok: boolean;
          p_mensagem_id?: string | null;
          p_erro?: string | null;
          p_culpa_do_chip?: boolean;
        };
        Returns: undefined;
      };
      whatsapp_receber: {
        Args: { p_token: string; p_evento: Json };
        Returns: string;
      };
      cancelar_subscricao: {
        Args: { p_id: string };
        Returns: boolean;
      };
      criar_acesso: {
        Args: {
          p_nome: string;
          p_email: string;
          p_senha: string;
          p_permissoes: string[];
          p_papel?: string;
        };
        Returns: string;
      };
      mudar_senha_do_membro: {
        Args: { p_membro: string; p_senha: string };
        Returns: undefined;
      };
      quem_sou: {
        Args: Record<PropertyKey, never>;
        Returns: {
          user_id: string;
          dono_id: string;
          eh_dono: boolean;
          nome: string;
          permissoes: string[];
        }[];
      };
      registar_pedido: {
        Args: {
          p_negocio: string;
          p_contacto: string;
          p_pedido: string;
          p_ramo?: string | null;
          p_prazo?: string | null;
        };
        Returns: string;
      };
      marcar_aviso: {
        Args: {
          p_id: string;
          p_estado: string;
          p_detalhe?: string | null;
        };
        Returns: undefined;
      };
      dono_da_agencia: {
        Args: Record<string, never>;
        Returns: string;
      };
      facet_counts: {
        Args: {
          p_field: string;
          p_kinds?: string[] | null;
          p_stages?: string[] | null;
          p_categories?: string[] | null;
          p_countries?: string[] | null;
          p_has_site?: boolean | null;
          p_region_id?: string | null;
          p_contactos?: string[] | null;
        };
        Returns: {
          value: string;
          count: number;
        }[];
      };
      current_owner_id: {
        Args: Record<string, never>;
        Returns: string;
      };
      generate_public_code: {
        Args: {
          p_length?: number;
        };
        Returns: string;
      };
      is_region_search_stale: {
        Args: {
          p_region_id: string;
          p_max_age_days?: number;
        };
        Returns: boolean;
      };
      is_site_live: {
        Args: {
          p_site_id: string;
        };
        Returns: boolean;
      };
      record_site_click: {
        Args: {
          p_public_code: string;
          p_target: Database["public"]["Enums"]["click_target"];
          p_target_value?: string;
          p_menu_item_id?: string;
          p_visit_id?: string;
          p_session_id?: string;
          p_visitor_hash?: string;
        };
        Returns: string;
      };
      record_site_visit: {
        Args: {
          p_public_code: string;
          p_visitor_hash?: string;
          p_session_id?: string;
          p_referrer?: string;
          p_device_type?: string;
          p_user_agent?: string;
          p_country_code?: string;
          p_city?: string;
          p_utm_source?: string;
          p_utm_medium?: string;
          p_utm_campaign?: string;
        };
        Returns: string;
      };
    };
    Enums: {
      click_target: "whatsapp" | "phone" | "email" | "directions" | "menu_item" | "social" | "external_link" | "other";
      deal_stage: "new" | "contacted" | "meeting_scheduled" | "proposal_sent" | "negotiating" | "won" | "lost" | "on_hold";
      site_status: "draft" | "published" | "expired" | "archived";
      site_template: "standard" | "food_service";
      website_kind: "none" | "social_only" | "real";
    };
    CompositeTypes: Record<string, never>;
  };
};

type PublicSchema = Database["public"];

export type Tables<T extends keyof PublicSchema["Tables"]> = PublicSchema["Tables"][T]["Row"];
export type TablesInsert<T extends keyof PublicSchema["Tables"]> = PublicSchema["Tables"][T]["Insert"];
export type TablesUpdate<T extends keyof PublicSchema["Tables"]> = PublicSchema["Tables"][T]["Update"];
export type Views<T extends keyof PublicSchema["Views"]> = PublicSchema["Views"][T]["Row"];
export type Enums<T extends keyof PublicSchema["Enums"]> = PublicSchema["Enums"][T];

/** Atalhos para as entidades mais usadas. */
export type SearchedRegion = Tables<"searched_regions">;
export type RegionSearch = Tables<"region_searches">;
export type Business = Tables<"businesses">;
export type GeneratedSite = Tables<"generated_sites">;
export type MenuItem = Tables<"menu_items">;
export type Deal = Tables<"deals">;
export type DealStageEvent = Tables<"deal_stage_events">;
export type SiteVisit = Tables<"site_visits">;
export type SiteClick = Tables<"site_clicks">;
export type MonthlySiteReport = Views<"monthly_site_report">;

export type SiteTemplate = Enums<"site_template">;
export type SiteStatus = Enums<"site_status">;
export type DealStage = Enums<"deal_stage">;
export type ClickTarget = Enums<"click_target">;
