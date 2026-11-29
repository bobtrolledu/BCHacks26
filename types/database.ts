export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "17.1"
  }
  graphql_public: {
    Tables: {
      [_ in never]: never
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      graphql: {
        Args: {
          extensions?: Json
          operationName?: string
          query?: string
          variables?: Json
        }
        Returns: Json
      }
    }
    Enums: {
      [_ in never]: never
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
  public: {
    Tables: {
      automation_runs: {
        Row: {
          automation_id: string
          dealership_id: string
          details: Json
          finished_at: string | null
          id: string
          items_created: number
          started_at: string
          status: Database["public"]["Enums"]["run_status"]
          trigger: Database["public"]["Enums"]["automation_trigger"]
          trigger_ref: string | null
        }
        Insert: {
          automation_id: string
          dealership_id: string
          details?: Json
          finished_at?: string | null
          id?: string
          items_created?: number
          started_at?: string
          status: Database["public"]["Enums"]["run_status"]
          trigger: Database["public"]["Enums"]["automation_trigger"]
          trigger_ref?: string | null
        }
        Update: {
          automation_id?: string
          dealership_id?: string
          details?: Json
          finished_at?: string | null
          id?: string
          items_created?: number
          started_at?: string
          status?: Database["public"]["Enums"]["run_status"]
          trigger?: Database["public"]["Enums"]["automation_trigger"]
          trigger_ref?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "automation_runs_automation_id_fkey"
            columns: ["automation_id"]
            isOneToOne: false
            referencedRelation: "automations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "automation_runs_dealership_id_fkey"
            columns: ["dealership_id"]
            isOneToOne: false
            referencedRelation: "dealerships"
            referencedColumns: ["id"]
          },
        ]
      }
      automations: {
        Row: {
          config: Json
          created_at: string
          dealership_id: string
          description: string | null
          id: string
          is_enabled: boolean
          last_run_at: string | null
          name: string
          template: Database["public"]["Enums"]["automation_template"]
          updated_at: string
        }
        Insert: {
          config?: Json
          created_at?: string
          dealership_id: string
          description?: string | null
          id?: string
          is_enabled?: boolean
          last_run_at?: string | null
          name: string
          template: Database["public"]["Enums"]["automation_template"]
          updated_at?: string
        }
        Update: {
          config?: Json
          created_at?: string
          dealership_id?: string
          description?: string | null
          id?: string
          is_enabled?: boolean
          last_run_at?: string | null
          name?: string
          template?: Database["public"]["Enums"]["automation_template"]
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "automations_dealership_id_fkey"
            columns: ["dealership_id"]
            isOneToOne: false
            referencedRelation: "dealerships"
            referencedColumns: ["id"]
          },
        ]
      }
      conversation_extractions: {
        Row: {
          confidence: number | null
          conversation_id: string
          created_at: string
          dealership_id: string
          id: string
          model: string
          prompt_version: string
          purchase_intent: Database["public"]["Enums"]["intent_level"] | null
          purchase_timeline: string | null
          raw_output: Json
          summary: string | null
          trade_in: boolean | null
        }
        Insert: {
          confidence?: number | null
          conversation_id: string
          created_at?: string
          dealership_id: string
          id?: string
          model: string
          prompt_version: string
          purchase_intent?: Database["public"]["Enums"]["intent_level"] | null
          purchase_timeline?: string | null
          raw_output?: Json
          summary?: string | null
          trade_in?: boolean | null
        }
        Update: {
          confidence?: number | null
          conversation_id?: string
          created_at?: string
          dealership_id?: string
          id?: string
          model?: string
          prompt_version?: string
          purchase_intent?: Database["public"]["Enums"]["intent_level"] | null
          purchase_timeline?: string | null
          raw_output?: Json
          summary?: string | null
          trade_in?: boolean | null
        }
        Relationships: [
          {
            foreignKeyName: "conversation_extractions_conversation_id_fkey"
            columns: ["conversation_id"]
            isOneToOne: false
            referencedRelation: "conversations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "conversation_extractions_dealership_id_fkey"
            columns: ["dealership_id"]
            isOneToOne: false
            referencedRelation: "dealerships"
            referencedColumns: ["id"]
          },
        ]
      }
      conversations: {
        Row: {
          content: string
          created_at: string
          customer_id: string
          dealership_id: string
          direction: Database["public"]["Enums"]["conversation_direction"]
          fts: unknown
          id: string
          occurred_at: string
          source: Database["public"]["Enums"]["data_source"]
          subject: string | null
          type: Database["public"]["Enums"]["conversation_type"]
          user_id: string | null
        }
        Insert: {
          content: string
          created_at?: string
          customer_id: string
          dealership_id: string
          direction: Database["public"]["Enums"]["conversation_direction"]
          fts?: unknown
          id?: string
          occurred_at: string
          source?: Database["public"]["Enums"]["data_source"]
          subject?: string | null
          type: Database["public"]["Enums"]["conversation_type"]
          user_id?: string | null
        }
        Update: {
          content?: string
          created_at?: string
          customer_id?: string
          dealership_id?: string
          direction?: Database["public"]["Enums"]["conversation_direction"]
          fts?: unknown
          id?: string
          occurred_at?: string
          source?: Database["public"]["Enums"]["data_source"]
          subject?: string | null
          type?: Database["public"]["Enums"]["conversation_type"]
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "conversations_customer_id_fkey"
            columns: ["customer_id"]
            isOneToOne: false
            referencedRelation: "customers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "conversations_dealership_id_fkey"
            columns: ["dealership_id"]
            isOneToOne: false
            referencedRelation: "dealerships"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "conversations_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      customer_alerts: {
        Row: {
          body_types: string[]
          budget_max: number | null
          budget_min: number | null
          created_at: string
          created_by: string | null
          customer_id: string
          dealership_id: string
          drivetrains: string[]
          features: string[]
          frequency: Database["public"]["Enums"]["alert_frequency"]
          id: string
          is_active: boolean
          last_triggered_at: string | null
          makes: string[]
          mileage_max: number | null
          models: string[]
          notify_customer: boolean
          updated_at: string
          year_min: number | null
        }
        Insert: {
          body_types?: string[]
          budget_max?: number | null
          budget_min?: number | null
          created_at?: string
          created_by?: string | null
          customer_id: string
          dealership_id: string
          drivetrains?: string[]
          features?: string[]
          frequency?: Database["public"]["Enums"]["alert_frequency"]
          id?: string
          is_active?: boolean
          last_triggered_at?: string | null
          makes?: string[]
          mileage_max?: number | null
          models?: string[]
          notify_customer?: boolean
          updated_at?: string
          year_min?: number | null
        }
        Update: {
          body_types?: string[]
          budget_max?: number | null
          budget_min?: number | null
          created_at?: string
          created_by?: string | null
          customer_id?: string
          dealership_id?: string
          drivetrains?: string[]
          features?: string[]
          frequency?: Database["public"]["Enums"]["alert_frequency"]
          id?: string
          is_active?: boolean
          last_triggered_at?: string | null
          makes?: string[]
          mileage_max?: number | null
          models?: string[]
          notify_customer?: boolean
          updated_at?: string
          year_min?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "customer_alerts_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "customer_alerts_customer_id_fkey"
            columns: ["customer_id"]
            isOneToOne: false
            referencedRelation: "customers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "customer_alerts_dealership_id_fkey"
            columns: ["dealership_id"]
            isOneToOne: false
            referencedRelation: "dealerships"
            referencedColumns: ["id"]
          },
        ]
      }
      customer_preferences: {
        Row: {
          category: Database["public"]["Enums"]["pref_category"]
          confidence: number
          conversation_id: string | null
          created_at: string
          customer_id: string
          dealership_id: string
          evidence_quote: string | null
          extraction_id: string | null
          id: string
          is_active: boolean
          normalized_value: string | null
          polarity: Database["public"]["Enums"]["pref_polarity"]
          source: Database["public"]["Enums"]["data_source"]
          stated_at: string
          strength: Database["public"]["Enums"]["preference_strength"]
          superseded_by: string | null
          updated_at: string
          value_number: number | null
          value_text: string | null
        }
        Insert: {
          category: Database["public"]["Enums"]["pref_category"]
          confidence?: number
          conversation_id?: string | null
          created_at?: string
          customer_id: string
          dealership_id: string
          evidence_quote?: string | null
          extraction_id?: string | null
          id?: string
          is_active?: boolean
          normalized_value?: string | null
          polarity?: Database["public"]["Enums"]["pref_polarity"]
          source: Database["public"]["Enums"]["data_source"]
          stated_at: string
          strength?: Database["public"]["Enums"]["preference_strength"]
          superseded_by?: string | null
          updated_at?: string
          value_number?: number | null
          value_text?: string | null
        }
        Update: {
          category?: Database["public"]["Enums"]["pref_category"]
          confidence?: number
          conversation_id?: string | null
          created_at?: string
          customer_id?: string
          dealership_id?: string
          evidence_quote?: string | null
          extraction_id?: string | null
          id?: string
          is_active?: boolean
          normalized_value?: string | null
          polarity?: Database["public"]["Enums"]["pref_polarity"]
          source?: Database["public"]["Enums"]["data_source"]
          stated_at?: string
          strength?: Database["public"]["Enums"]["preference_strength"]
          superseded_by?: string | null
          updated_at?: string
          value_number?: number | null
          value_text?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "customer_preferences_conversation_id_fkey"
            columns: ["conversation_id"]
            isOneToOne: false
            referencedRelation: "conversations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "customer_preferences_customer_id_fkey"
            columns: ["customer_id"]
            isOneToOne: false
            referencedRelation: "customers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "customer_preferences_dealership_id_fkey"
            columns: ["dealership_id"]
            isOneToOne: false
            referencedRelation: "dealerships"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "customer_preferences_extraction_id_fkey"
            columns: ["extraction_id"]
            isOneToOne: false
            referencedRelation: "conversation_extractions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "customer_preferences_superseded_by_fkey"
            columns: ["superseded_by"]
            isOneToOne: false
            referencedRelation: "customer_preferences"
            referencedColumns: ["id"]
          },
        ]
      }
      customer_profiles: {
        Row: {
          budget_flexible: boolean | null
          budget_max: number | null
          budget_min: number | null
          conflicts: Json
          created_at: string
          customer_id: string
          dealership_id: string
          desired_features: string[]
          excluded_body_types: string[]
          excluded_makes: string[]
          generated_at: string
          id: string
          mileage_max: number | null
          preferred_body_types: string[]
          preferred_drivetrains: string[]
          preferred_fuel_types: string[]
          preferred_makes: string[]
          preferred_models: string[]
          purchase_intent: Database["public"]["Enums"]["intent_level"] | null
          purchase_timeline: string | null
          source: Database["public"]["Enums"]["data_source"]
          summary: string | null
          trade_in: boolean | null
          updated_at: string
          use_cases: string[]
          year_min: number | null
        }
        Insert: {
          budget_flexible?: boolean | null
          budget_max?: number | null
          budget_min?: number | null
          conflicts?: Json
          created_at?: string
          customer_id: string
          dealership_id: string
          desired_features?: string[]
          excluded_body_types?: string[]
          excluded_makes?: string[]
          generated_at?: string
          id?: string
          mileage_max?: number | null
          preferred_body_types?: string[]
          preferred_drivetrains?: string[]
          preferred_fuel_types?: string[]
          preferred_makes?: string[]
          preferred_models?: string[]
          purchase_intent?: Database["public"]["Enums"]["intent_level"] | null
          purchase_timeline?: string | null
          source: Database["public"]["Enums"]["data_source"]
          summary?: string | null
          trade_in?: boolean | null
          updated_at?: string
          use_cases?: string[]
          year_min?: number | null
        }
        Update: {
          budget_flexible?: boolean | null
          budget_max?: number | null
          budget_min?: number | null
          conflicts?: Json
          created_at?: string
          customer_id?: string
          dealership_id?: string
          desired_features?: string[]
          excluded_body_types?: string[]
          excluded_makes?: string[]
          generated_at?: string
          id?: string
          mileage_max?: number | null
          preferred_body_types?: string[]
          preferred_drivetrains?: string[]
          preferred_fuel_types?: string[]
          preferred_makes?: string[]
          preferred_models?: string[]
          purchase_intent?: Database["public"]["Enums"]["intent_level"] | null
          purchase_timeline?: string | null
          source?: Database["public"]["Enums"]["data_source"]
          summary?: string | null
          trade_in?: boolean | null
          updated_at?: string
          use_cases?: string[]
          year_min?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "customer_profiles_customer_id_fkey"
            columns: ["customer_id"]
            isOneToOne: true
            referencedRelation: "customers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "customer_profiles_dealership_id_fkey"
            columns: ["dealership_id"]
            isOneToOne: false
            referencedRelation: "dealerships"
            referencedColumns: ["id"]
          },
        ]
      }
      customers: {
        Row: {
          assigned_user_id: string | null
          auth_user_id: string | null
          consent_recorded_at: string | null
          contact_consent: boolean
          created_at: string
          dealership_id: string
          email: string | null
          first_name: string
          id: string
          last_contacted_at: string | null
          last_name: string
          lead_status: Database["public"]["Enums"]["lead_status"]
          phone: string | null
          purchased_at: string | null
          status: Database["public"]["Enums"]["customer_status"]
          updated_at: string
        }
        Insert: {
          assigned_user_id?: string | null
          auth_user_id?: string | null
          consent_recorded_at?: string | null
          contact_consent?: boolean
          created_at?: string
          dealership_id: string
          email?: string | null
          first_name: string
          id?: string
          last_contacted_at?: string | null
          last_name: string
          lead_status?: Database["public"]["Enums"]["lead_status"]
          phone?: string | null
          purchased_at?: string | null
          status?: Database["public"]["Enums"]["customer_status"]
          updated_at?: string
        }
        Update: {
          assigned_user_id?: string | null
          auth_user_id?: string | null
          consent_recorded_at?: string | null
          contact_consent?: boolean
          created_at?: string
          dealership_id?: string
          email?: string | null
          first_name?: string
          id?: string
          last_contacted_at?: string | null
          last_name?: string
          lead_status?: Database["public"]["Enums"]["lead_status"]
          phone?: string | null
          purchased_at?: string | null
          status?: Database["public"]["Enums"]["customer_status"]
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "customers_assigned_user_id_fkey"
            columns: ["assigned_user_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "customers_dealership_id_fkey"
            columns: ["dealership_id"]
            isOneToOne: false
            referencedRelation: "dealerships"
            referencedColumns: ["id"]
          },
        ]
      }
      dealerships: {
        Row: {
          created_at: string
          id: string
          name: string
          timezone: string
          updated_at: string
        }
        Insert: {
          created_at?: string
          id?: string
          name: string
          timezone?: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          id?: string
          name?: string
          timezone?: string
          updated_at?: string
        }
        Relationships: []
      }
      embeddings: {
        Row: {
          chunk_index: number
          content: string
          content_type: Database["public"]["Enums"]["embedding_type"]
          created_at: string
          dealership_id: string
          embedding: string
          id: string
          model: string
          source_id: string
        }
        Insert: {
          chunk_index?: number
          content: string
          content_type: Database["public"]["Enums"]["embedding_type"]
          created_at?: string
          dealership_id: string
          embedding: string
          id?: string
          model: string
          source_id: string
        }
        Update: {
          chunk_index?: number
          content?: string
          content_type?: Database["public"]["Enums"]["embedding_type"]
          created_at?: string
          dealership_id?: string
          embedding?: string
          id?: string
          model?: string
          source_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "embeddings_dealership_id_fkey"
            columns: ["dealership_id"]
            isOneToOne: false
            referencedRelation: "dealerships"
            referencedColumns: ["id"]
          },
        ]
      }
      insights: {
        Row: {
          category: string | null
          created_at: string
          created_by: string | null
          criteria: Json | null
          customer_count: number
          dealership_id: string
          frequency: Database["public"]["Enums"]["insight_frequency"]
          id: string
          is_saved: boolean
          kind: Database["public"]["Enums"]["insight_kind"]
          last_run_at: string | null
          query: string | null
          result: Json
          suggested_action: string | null
          summary: string | null
          title: string
          updated_at: string
        }
        Insert: {
          category?: string | null
          created_at?: string
          created_by?: string | null
          criteria?: Json | null
          customer_count?: number
          dealership_id: string
          frequency?: Database["public"]["Enums"]["insight_frequency"]
          id?: string
          is_saved?: boolean
          kind: Database["public"]["Enums"]["insight_kind"]
          last_run_at?: string | null
          query?: string | null
          result?: Json
          suggested_action?: string | null
          summary?: string | null
          title: string
          updated_at?: string
        }
        Update: {
          category?: string | null
          created_at?: string
          created_by?: string | null
          criteria?: Json | null
          customer_count?: number
          dealership_id?: string
          frequency?: Database["public"]["Enums"]["insight_frequency"]
          id?: string
          is_saved?: boolean
          kind?: Database["public"]["Enums"]["insight_kind"]
          last_run_at?: string | null
          query?: string | null
          result?: Json
          suggested_action?: string | null
          summary?: string | null
          title?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "insights_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "insights_dealership_id_fkey"
            columns: ["dealership_id"]
            isOneToOne: false
            referencedRelation: "dealerships"
            referencedColumns: ["id"]
          },
        ]
      }
      marketplace_listings: {
        Row: {
          dealership_id: string
          published_at: string
          published_by: string
          vehicle_id: string
        }
        Insert: {
          dealership_id: string
          published_at?: string
          published_by: string
          vehicle_id: string
        }
        Update: {
          dealership_id?: string
          published_at?: string
          published_by?: string
          vehicle_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "marketplace_listings_dealership_id_fkey"
            columns: ["dealership_id"]
            isOneToOne: false
            referencedRelation: "dealerships"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "marketplace_listings_published_by_fkey"
            columns: ["published_by"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "marketplace_listings_vehicle_id_fkey"
            columns: ["vehicle_id"]
            isOneToOne: true
            referencedRelation: "vehicles"
            referencedColumns: ["id"]
          },
        ]
      }
      marketplace_rate_limits: {
        Row: {
          owner_id: string
          request_count: number
          window_started_at: string
        }
        Insert: {
          owner_id: string
          request_count: number
          window_started_at: string
        }
        Update: {
          owner_id?: string
          request_count?: number
          window_started_at?: string
        }
        Relationships: []
      }
      match_events: {
        Row: {
          created_at: string
          customer_id: string
          dealership_id: string
          evidence_quote: string | null
          id: string
          opportunity_id: string | null
          reasons: string[]
          score: number
          trigger: Database["public"]["Enums"]["match_trigger"]
          vehicle_id: string
        }
        Insert: {
          created_at?: string
          customer_id: string
          dealership_id: string
          evidence_quote?: string | null
          id?: string
          opportunity_id?: string | null
          reasons?: string[]
          score: number
          trigger: Database["public"]["Enums"]["match_trigger"]
          vehicle_id: string
        }
        Update: {
          created_at?: string
          customer_id?: string
          dealership_id?: string
          evidence_quote?: string | null
          id?: string
          opportunity_id?: string | null
          reasons?: string[]
          score?: number
          trigger?: Database["public"]["Enums"]["match_trigger"]
          vehicle_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "match_events_customer_id_fkey"
            columns: ["customer_id"]
            isOneToOne: false
            referencedRelation: "customers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "match_events_dealership_id_fkey"
            columns: ["dealership_id"]
            isOneToOne: false
            referencedRelation: "dealerships"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "match_events_opportunity_id_fkey"
            columns: ["opportunity_id"]
            isOneToOne: false
            referencedRelation: "opportunities"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "match_events_vehicle_id_fkey"
            columns: ["vehicle_id"]
            isOneToOne: false
            referencedRelation: "vehicles"
            referencedColumns: ["id"]
          },
        ]
      }
      match_feed_reads: {
        Row: {
          dealership_id: string
          seen_at: string
          user_id: string
        }
        Insert: {
          dealership_id: string
          seen_at?: string
          user_id: string
        }
        Update: {
          dealership_id?: string
          seen_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "match_feed_reads_dealership_id_fkey"
            columns: ["dealership_id"]
            isOneToOne: false
            referencedRelation: "dealerships"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "match_feed_reads_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: true
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      notifications: {
        Row: {
          automation_run_id: string | null
          body: string | null
          created_at: string
          dealership_id: string
          dedupe_key: string | null
          id: string
          link: string | null
          read_at: string | null
          title: string
          type: string
          user_id: string
        }
        Insert: {
          automation_run_id?: string | null
          body?: string | null
          created_at?: string
          dealership_id: string
          dedupe_key?: string | null
          id?: string
          link?: string | null
          read_at?: string | null
          title: string
          type: string
          user_id: string
        }
        Update: {
          automation_run_id?: string | null
          body?: string | null
          created_at?: string
          dealership_id?: string
          dedupe_key?: string | null
          id?: string
          link?: string | null
          read_at?: string | null
          title?: string
          type?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "notifications_automation_run_id_fkey"
            columns: ["automation_run_id"]
            isOneToOne: false
            referencedRelation: "automation_runs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "notifications_dealership_id_fkey"
            columns: ["dealership_id"]
            isOneToOne: false
            referencedRelation: "dealerships"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "notifications_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      opportunities: {
        Row: {
          assigned_user_id: string | null
          created_at: string
          customer_id: string
          dealership_id: string
          explanation: string | null
          id: string
          intent_score: number | null
          is_priority: boolean
          reasons: string[]
          score: number
          score_breakdown: Json
          source: Database["public"]["Enums"]["opportunity_source"]
          status: Database["public"]["Enums"]["opportunity_status"]
          suitability_score: number | null
          updated_at: string
          vehicle_id: string
        }
        Insert: {
          assigned_user_id?: string | null
          created_at?: string
          customer_id: string
          dealership_id: string
          explanation?: string | null
          id?: string
          intent_score?: number | null
          is_priority?: boolean
          reasons?: string[]
          score: number
          score_breakdown?: Json
          source?: Database["public"]["Enums"]["opportunity_source"]
          status?: Database["public"]["Enums"]["opportunity_status"]
          suitability_score?: number | null
          updated_at?: string
          vehicle_id: string
        }
        Update: {
          assigned_user_id?: string | null
          created_at?: string
          customer_id?: string
          dealership_id?: string
          explanation?: string | null
          id?: string
          intent_score?: number | null
          is_priority?: boolean
          reasons?: string[]
          score?: number
          score_breakdown?: Json
          source?: Database["public"]["Enums"]["opportunity_source"]
          status?: Database["public"]["Enums"]["opportunity_status"]
          suitability_score?: number | null
          updated_at?: string
          vehicle_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "opportunities_assigned_user_id_fkey"
            columns: ["assigned_user_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "opportunities_customer_id_fkey"
            columns: ["customer_id"]
            isOneToOne: false
            referencedRelation: "customers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "opportunities_dealership_id_fkey"
            columns: ["dealership_id"]
            isOneToOne: false
            referencedRelation: "dealerships"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "opportunities_vehicle_id_fkey"
            columns: ["vehicle_id"]
            isOneToOne: false
            referencedRelation: "vehicles"
            referencedColumns: ["id"]
          },
        ]
      }
      opportunity_evidence: {
        Row: {
          conversation_id: string
          created_at: string
          dealership_id: string
          excerpt: string
          id: string
          opportunity_id: string
          preference_id: string | null
        }
        Insert: {
          conversation_id: string
          created_at?: string
          dealership_id: string
          excerpt: string
          id?: string
          opportunity_id: string
          preference_id?: string | null
        }
        Update: {
          conversation_id?: string
          created_at?: string
          dealership_id?: string
          excerpt?: string
          id?: string
          opportunity_id?: string
          preference_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "opportunity_evidence_conversation_id_fkey"
            columns: ["conversation_id"]
            isOneToOne: false
            referencedRelation: "conversations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "opportunity_evidence_dealership_id_fkey"
            columns: ["dealership_id"]
            isOneToOne: false
            referencedRelation: "dealerships"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "opportunity_evidence_opportunity_id_fkey"
            columns: ["opportunity_id"]
            isOneToOne: false
            referencedRelation: "opportunities"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "opportunity_evidence_preference_id_fkey"
            columns: ["preference_id"]
            isOneToOne: false
            referencedRelation: "customer_preferences"
            referencedColumns: ["id"]
          },
        ]
      }
      ownership_reviews: {
        Row: {
          created_at: string
          dealership_id: string
          id: string
          previous_owner_id: string | null
          reason: string
          record_id: string
          record_type: string
          resolved_at: string | null
          resolved_by: string | null
        }
        Insert: {
          created_at?: string
          dealership_id: string
          id?: string
          previous_owner_id?: string | null
          reason: string
          record_id: string
          record_type: string
          resolved_at?: string | null
          resolved_by?: string | null
        }
        Update: {
          created_at?: string
          dealership_id?: string
          id?: string
          previous_owner_id?: string | null
          reason?: string
          record_id?: string
          record_type?: string
          resolved_at?: string | null
          resolved_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "ownership_reviews_dealership_id_fkey"
            columns: ["dealership_id"]
            isOneToOne: false
            referencedRelation: "dealerships"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ownership_reviews_previous_owner_id_fkey"
            columns: ["previous_owner_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ownership_reviews_resolved_by_fkey"
            columns: ["resolved_by"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      shopper_profiles: {
        Row: {
          body_type: string | null
          created_at: string
          drivetrain: string | null
          embedding: string
          expires_at: string
          max_price: number | null
          name: string
          needs: string
          owner_id: string
          updated_at: string
        }
        Insert: {
          body_type?: string | null
          created_at?: string
          drivetrain?: string | null
          embedding: string
          expires_at?: string
          max_price?: number | null
          name: string
          needs: string
          owner_id: string
          updated_at?: string
        }
        Update: {
          body_type?: string | null
          created_at?: string
          drivetrain?: string | null
          embedding?: string
          expires_at?: string
          max_price?: number | null
          name?: string
          needs?: string
          owner_id?: string
          updated_at?: string
        }
        Relationships: []
      }
      tasks: {
        Row: {
          assigned_user_id: string | null
          automation_run_id: string | null
          created_at: string
          customer_id: string
          dealership_id: string
          dedupe_key: string | null
          description: string | null
          due_at: string | null
          id: string
          is_priority: boolean
          opportunity_id: string | null
          status: Database["public"]["Enums"]["task_status"]
          title: string
          type: string
          updated_at: string
        }
        Insert: {
          assigned_user_id?: string | null
          automation_run_id?: string | null
          created_at?: string
          customer_id: string
          dealership_id: string
          dedupe_key?: string | null
          description?: string | null
          due_at?: string | null
          id?: string
          is_priority?: boolean
          opportunity_id?: string | null
          status?: Database["public"]["Enums"]["task_status"]
          title: string
          type?: string
          updated_at?: string
        }
        Update: {
          assigned_user_id?: string | null
          automation_run_id?: string | null
          created_at?: string
          customer_id?: string
          dealership_id?: string
          dedupe_key?: string | null
          description?: string | null
          due_at?: string | null
          id?: string
          is_priority?: boolean
          opportunity_id?: string | null
          status?: Database["public"]["Enums"]["task_status"]
          title?: string
          type?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "tasks_assigned_user_id_fkey"
            columns: ["assigned_user_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tasks_automation_run_id_fkey"
            columns: ["automation_run_id"]
            isOneToOne: false
            referencedRelation: "automation_runs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tasks_customer_id_fkey"
            columns: ["customer_id"]
            isOneToOne: false
            referencedRelation: "customers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tasks_dealership_id_fkey"
            columns: ["dealership_id"]
            isOneToOne: false
            referencedRelation: "dealerships"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tasks_opportunity_id_fkey"
            columns: ["opportunity_id"]
            isOneToOne: false
            referencedRelation: "opportunities"
            referencedColumns: ["id"]
          },
        ]
      }
      users: {
        Row: {
          created_at: string
          dealership_id: string
          email: string
          full_name: string
          id: string
          role: Database["public"]["Enums"]["user_role"]
          updated_at: string
        }
        Insert: {
          created_at?: string
          dealership_id: string
          email: string
          full_name: string
          id: string
          role?: Database["public"]["Enums"]["user_role"]
          updated_at?: string
        }
        Update: {
          created_at?: string
          dealership_id?: string
          email?: string
          full_name?: string
          id?: string
          role?: Database["public"]["Enums"]["user_role"]
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "users_dealership_id_fkey"
            columns: ["dealership_id"]
            isOneToOne: false
            referencedRelation: "dealerships"
            referencedColumns: ["id"]
          },
        ]
      }
      vehicles: {
        Row: {
          acquired_at: string
          body_type: string
          created_at: string
          dealership_id: string
          description: string | null
          drivetrain: string
          engine: string | null
          exterior_color: string | null
          features: string[]
          fuel_type: string
          id: string
          image_url: string | null
          make: string
          mileage: number
          model: string
          price: number
          seats: number | null
          status: Database["public"]["Enums"]["vehicle_status"]
          stock_number: string | null
          transmission: string | null
          trim: string | null
          updated_at: string
          vin: string | null
          year: number
        }
        Insert: {
          acquired_at?: string
          body_type: string
          created_at?: string
          dealership_id: string
          description?: string | null
          drivetrain: string
          engine?: string | null
          exterior_color?: string | null
          features?: string[]
          fuel_type: string
          id?: string
          image_url?: string | null
          make: string
          mileage?: number
          model: string
          price: number
          seats?: number | null
          status?: Database["public"]["Enums"]["vehicle_status"]
          stock_number?: string | null
          transmission?: string | null
          trim?: string | null
          updated_at?: string
          vin?: string | null
          year: number
        }
        Update: {
          acquired_at?: string
          body_type?: string
          created_at?: string
          dealership_id?: string
          description?: string | null
          drivetrain?: string
          engine?: string | null
          exterior_color?: string | null
          features?: string[]
          fuel_type?: string
          id?: string
          image_url?: string | null
          make?: string
          mileage?: number
          model?: string
          price?: number
          seats?: number | null
          status?: Database["public"]["Enums"]["vehicle_status"]
          stock_number?: string | null
          transmission?: string | null
          trim?: string | null
          updated_at?: string
          vin?: string | null
          year?: number
        }
        Relationships: [
          {
            foreignKeyName: "vehicles_dealership_id_fkey"
            columns: ["dealership_id"]
            isOneToOne: false
            referencedRelation: "dealerships"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      consume_marketplace_rate_limit: { Args: never; Returns: boolean }
      current_dealership_id: { Args: never; Returns: string }
      is_manager: { Args: never; Returns: boolean }
      match_embeddings: {
        Args: {
          match_count?: number
          match_types: Database["public"]["Enums"]["embedding_type"][]
          min_similarity?: number
          query_embedding: string
        }
        Returns: {
          chunk_index: number
          content: string
          content_type: Database["public"]["Enums"]["embedding_type"]
          similarity: number
          source_id: string
        }[]
      }
      reassign_salesperson_records: {
        Args: { target_dealership: string }
        Returns: Json
      }
      resolve_vehicle_terms: {
        Args: {
          min_margin?: number
          min_similarity?: number
          target_dealership: string
          terms: string[]
        }
        Returns: {
          kind: string
          score: number
          term: string
          value: string
        }[]
      }
      search_conversations: {
        Args: { match_count?: number; search_query: string }
        Returns: {
          content: string
          conversation_id: string
          customer_id: string
          rank: number
        }[]
      }
      search_marketplace_vehicles: {
        Args: { match_count?: number; min_similarity?: number }
        Returns: {
          body_type: string
          dealership_name: string
          description: string
          drivetrain: string
          features: string[]
          fuel_type: string
          id: string
          make: string
          mileage: number
          model: string
          price: number
          similarity: number
          trim: string
          year: number
        }[]
      }
    }
    Enums: {
      alert_frequency: "instant" | "daily" | "weekly"
      automation_template:
        | "new_inventory_match"
        | "dormant_lead_recovery"
        | "high_intent_customer"
      automation_trigger: "event" | "schedule" | "manual"
      conversation_direction: "inbound" | "outbound" | "internal"
      conversation_type: "email" | "sms" | "call" | "note"
      customer_status: "active" | "dormant" | "purchased" | "lost"
      data_source: "seed" | "ai" | "manual" | "csv"
      embedding_type: "conversation" | "customer_profile" | "vehicle"
      insight_frequency: "none" | "daily" | "weekly"
      insight_kind: "proactive" | "query"
      intent_level: "low" | "medium" | "high"
      lead_status:
        | "new"
        | "interested"
        | "follow_up_required"
        | "in_talks"
        | "dormant"
        | "re_engaged"
        | "converted"
        | "lost"
      match_trigger:
        | "vehicle_added"
        | "customer_signed_up"
        | "preferences_updated"
      opportunity_source:
        | "matching"
        | "automation"
        | "manual"
        | "insight"
        | "seed"
      opportunity_status:
        | "new"
        | "contacted"
        | "interested"
        | "dismissed"
        | "won"
        | "lost"
      pref_category:
        | "make"
        | "model"
        | "body_type"
        | "drivetrain"
        | "fuel_type"
        | "transmission"
        | "feature"
        | "performance"
        | "budget_min"
        | "budget_max"
        | "budget_flexibility"
        | "mileage_max"
        | "year_min"
        | "year_max"
        | "use_case"
      pref_polarity: "include" | "exclude"
      preference_strength: "required" | "preferred" | "flexible"
      run_status: "success" | "skipped" | "failed"
      task_status: "open" | "done" | "dismissed"
      user_role: "manager" | "salesperson"
      vehicle_status: "available" | "pending" | "sold"
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] &
        DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] &
        DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R
      }
      ? R
      : never
    : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I
      }
      ? I
      : never
    : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U
      }
      ? U
      : never
    : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  graphql_public: {
    Enums: {},
  },
  public: {
    Enums: {
      alert_frequency: ["instant", "daily", "weekly"],
      automation_template: [
        "new_inventory_match",
        "dormant_lead_recovery",
        "high_intent_customer",
      ],
      automation_trigger: ["event", "schedule", "manual"],
      conversation_direction: ["inbound", "outbound", "internal"],
      conversation_type: ["email", "sms", "call", "note"],
      customer_status: ["active", "dormant", "purchased", "lost"],
      data_source: ["seed", "ai", "manual", "csv"],
      embedding_type: ["conversation", "customer_profile", "vehicle"],
      insight_frequency: ["none", "daily", "weekly"],
      insight_kind: ["proactive", "query"],
      intent_level: ["low", "medium", "high"],
      lead_status: [
        "new",
        "interested",
        "follow_up_required",
        "in_talks",
        "dormant",
        "re_engaged",
        "converted",
        "lost",
      ],
      match_trigger: [
        "vehicle_added",
        "customer_signed_up",
        "preferences_updated",
      ],
      opportunity_source: [
        "matching",
        "automation",
        "manual",
        "insight",
        "seed",
      ],
      opportunity_status: [
        "new",
        "contacted",
        "interested",
        "dismissed",
        "won",
        "lost",
      ],
      pref_category: [
        "make",
        "model",
        "body_type",
        "drivetrain",
        "fuel_type",
        "transmission",
        "feature",
        "performance",
        "budget_min",
        "budget_max",
        "budget_flexibility",
        "mileage_max",
        "year_min",
        "year_max",
        "use_case",
      ],
      pref_polarity: ["include", "exclude"],
      preference_strength: ["required", "preferred", "flexible"],
      run_status: ["success", "skipped", "failed"],
      task_status: ["open", "done", "dismissed"],
      user_role: ["manager", "salesperson"],
      vehicle_status: ["available", "pending", "sold"],
    },
  },
} as const
