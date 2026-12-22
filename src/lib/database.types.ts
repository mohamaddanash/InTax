// Generated from the live Supabase schema (project "intax").
// Regenerate with: npx supabase gen types typescript --project-id qzpubwsrpuxhvimyytgx > src/lib/database.types.ts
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
  public: {
    Tables: {
      chunks: {
        Row: {
          article_ref: string | null
          chunk_index: number | null
          effective_from: string | null
          effective_to: string | null
          embedding: string | null
          embedding_model: string | null
          fts: unknown
          id: string
          source_id: string
          text: string
          topic: string | null
        }
        ComputedFields: never
        Insert: {
          article_ref?: string | null
          chunk_index?: number | null
          effective_from?: string | null
          effective_to?: string | null
          embedding?: string | null
          embedding_model?: string | null
          fts?: never
          id?: string
          source_id: string
          text: string
          topic?: string | null
        }
        Update: {
          article_ref?: string | null
          chunk_index?: number | null
          effective_from?: string | null
          effective_to?: string | null
          embedding?: string | null
          embedding_model?: string | null
          fts?: never
          id?: string
          source_id?: string
          text?: string
          topic?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "chunks_source_id_fkey"
            columns: ["source_id"]
            isOneToOne: false
            referencedRelation: "source_documents"
            referencedColumns: ["id"]
          },
        ]
      }
      citations: {
        Row: {
          chunk_id: string
          cited_text: string
          id: string
          message_id: string
          position: number
        }
        ComputedFields: never
        Insert: {
          chunk_id: string
          cited_text: string
          id?: string
          message_id: string
          position?: number
        }
        Update: {
          chunk_id?: string
          cited_text?: string
          id?: string
          message_id?: string
          position?: number
        }
        Relationships: [
          {
            foreignKeyName: "citations_chunk_id_fkey"
            columns: ["chunk_id"]
            isOneToOne: false
            referencedRelation: "chunks"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "citations_message_id_fkey"
            columns: ["message_id"]
            isOneToOne: false
            referencedRelation: "messages"
            referencedColumns: ["id"]
          },
        ]
      }
      conversations: {
        Row: {
          created_at: string
          deleted_at: string | null
          id: string
          title: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          deleted_at?: string | null
          id?: string
          title?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          deleted_at?: string | null
          id?: string
          title?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "conversations_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      eval_questions: {
        Row: {
          id: string
          question: string
          reference_answer: string
          source_chunk_id: string | null
          topic: string
        }
        ComputedFields: never
        Insert: {
          id?: string
          question: string
          reference_answer: string
          source_chunk_id?: string | null
          topic: string
        }
        Update: {
          id?: string
          question?: string
          reference_answer?: string
          source_chunk_id?: string | null
          topic?: string
        }
        Relationships: [
          {
            foreignKeyName: "eval_questions_source_chunk_id_fkey"
            columns: ["source_chunk_id"]
            isOneToOne: false
            referencedRelation: "chunks"
            referencedColumns: ["id"]
          },
        ]
      }
      feedback: {
        Row: {
          comment: string | null
          created_at: string
          id: string
          message_id: string
          rating: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          comment?: string | null
          created_at?: string
          id?: string
          message_id: string
          rating: string
          user_id: string
        }
        Update: {
          comment?: string | null
          created_at?: string
          id?: string
          message_id?: string
          rating?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "feedback_message_id_fkey"
            columns: ["message_id"]
            isOneToOne: false
            referencedRelation: "messages"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "feedback_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      firms: {
        Row: {
          city: string | null
          created_at: string
          id: string
          monthly_token_limit: number | null
          name: string
          owner_id: string | null
          used_points: number | null
        }
        ComputedFields: never
        Insert: {
          city?: string | null
          created_at?: string
          id?: string
          monthly_token_limit?: number | null
          name: string
          owner_id?: string | null
          used_points?: number | null
        }
        Update: {
          city?: string | null
          created_at?: string
          id?: string
          monthly_token_limit?: number | null
          name?: string
          owner_id?: string | null
          used_points?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "firms_owner_id_fkey"
            columns: ["owner_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      invitations: {
        Row: {
          accepted_user_id: string | null
          allocated_tokens: number
          created_at: string
          email: string
          expires_at: string
          firm_id: string
          id: string
          invited_by: string | null
          status: string
          token: string
        }
        ComputedFields: never
        Insert: {
          accepted_user_id?: string | null
          allocated_tokens?: number
          created_at?: string
          email: string
          expires_at?: string
          firm_id: string
          id?: string
          invited_by?: string | null
          status?: string
          token?: string
        }
        Update: {
          accepted_user_id?: string | null
          allocated_tokens?: number
          created_at?: string
          email?: string
          expires_at?: string
          firm_id?: string
          id?: string
          invited_by?: string | null
          status?: string
          token?: string
        }
        Relationships: [
          {
            foreignKeyName: "invitations_accepted_user_id_fkey"
            columns: ["accepted_user_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "invitations_firm_id_fkey"
            columns: ["firm_id"]
            isOneToOne: false
            referencedRelation: "firms"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "invitations_invited_by_fkey"
            columns: ["invited_by"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      messages: {
        Row: {
          confidence: string | null
          content: string
          conversation_id: string
          created_at: string
          id: string
          input_tokens: number | null
          input_type: string
          latency_ms: number | null
          model: string | null
          output_tokens: number | null
          role: string
          upload_id: string | null
        }
        ComputedFields: never
        Insert: {
          confidence?: string | null
          content: string
          conversation_id: string
          created_at?: string
          id?: string
          input_tokens?: number | null
          input_type?: string
          latency_ms?: number | null
          model?: string | null
          output_tokens?: number | null
          role: string
          upload_id?: string | null
        }
        Update: {
          confidence?: string | null
          content?: string
          conversation_id?: string
          created_at?: string
          id?: string
          input_tokens?: number | null
          input_type?: string
          latency_ms?: number | null
          model?: string | null
          output_tokens?: number | null
          role?: string
          upload_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "messages_conversation_id_fkey"
            columns: ["conversation_id"]
            isOneToOne: false
            referencedRelation: "conversations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "messages_upload_id_fkey"
            columns: ["upload_id"]
            isOneToOne: false
            referencedRelation: "uploads"
            referencedColumns: ["id"]
          },
        ]
      }
      packages: {
        Row: {
          audience: string
          created_at: string
          currency: string
          id: string
          is_active: boolean
          max_seats: number | null
          name: string
          price: number
          tokens: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          audience: string
          created_at?: string
          currency?: string
          id?: string
          is_active?: boolean
          max_seats?: number | null
          name: string
          price: number
          tokens: number
          updated_at?: string
        }
        Update: {
          audience?: string
          created_at?: string
          currency?: string
          id?: string
          is_active?: boolean
          max_seats?: number | null
          name?: string
          price?: number
          tokens?: number
          updated_at?: string
        }
        Relationships: []
      }
      purchases: {
        Row: {
          amount_paid: number
          buyer_user_id: string
          created_at: string
          currency: string
          firm_id: string | null
          id: string
          notes: string | null
          package_id: string
          paid_at: string | null
          sales_staff_id: string | null
          status: string
          tokens_granted: number
        }
        ComputedFields: never
        Insert: {
          amount_paid: number
          buyer_user_id: string
          created_at?: string
          currency?: string
          firm_id?: string | null
          id?: string
          notes?: string | null
          package_id: string
          paid_at?: string | null
          sales_staff_id?: string | null
          status?: string
          tokens_granted: number
        }
        Update: {
          amount_paid?: number
          buyer_user_id?: string
          created_at?: string
          currency?: string
          firm_id?: string | null
          id?: string
          notes?: string | null
          package_id?: string
          paid_at?: string | null
          sales_staff_id?: string | null
          status?: string
          tokens_granted?: number
        }
        Relationships: [
          {
            foreignKeyName: "purchases_buyer_user_id_fkey"
            columns: ["buyer_user_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "purchases_firm_id_fkey"
            columns: ["firm_id"]
            isOneToOne: false
            referencedRelation: "firms"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "purchases_package_id_fkey"
            columns: ["package_id"]
            isOneToOne: false
            referencedRelation: "packages"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "purchases_sales_staff_id_fkey"
            columns: ["sales_staff_id"]
            isOneToOne: false
            referencedRelation: "staff"
            referencedColumns: ["user_id"]
          },
        ]
      }
      source_documents: {
        Row: {
          created_at: string
          file_path: string | null
          id: string
          issued_on: string | null
          language: string
          number: string | null
          title: string
          type: string
          url: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          file_path?: string | null
          id?: string
          issued_on?: string | null
          language?: string
          number?: string | null
          title: string
          type: string
          url?: string | null
        }
        Update: {
          created_at?: string
          file_path?: string | null
          id?: string
          issued_on?: string | null
          language?: string
          number?: string | null
          title?: string
          type?: string
          url?: string | null
        }
        Relationships: []
      }
      staff: {
        Row: {
          created_at: string
          staff_role: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          staff_role: string
          user_id: string
        }
        Update: {
          created_at?: string
          staff_role?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "staff_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: true
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      token_ledger: {
        Row: {
          created_at: string
          created_by: string | null
          delta: number
          firm_id: string | null
          id: string
          note: string | null
          purchase_id: string | null
          reason: string
          usage_event_id: string | null
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string | null
          delta: number
          firm_id?: string | null
          id?: string
          note?: string | null
          purchase_id?: string | null
          reason: string
          usage_event_id?: string | null
          user_id?: string | null
        }
        Update: {
          created_at?: string
          created_by?: string | null
          delta?: number
          firm_id?: string | null
          id?: string
          note?: string | null
          purchase_id?: string | null
          reason?: string
          usage_event_id?: string | null
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "token_ledger_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "token_ledger_firm_id_fkey"
            columns: ["firm_id"]
            isOneToOne: false
            referencedRelation: "firms"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "token_ledger_purchase_id_fkey"
            columns: ["purchase_id"]
            isOneToOne: false
            referencedRelation: "purchases"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "token_ledger_usage_event_id_fkey"
            columns: ["usage_event_id"]
            isOneToOne: false
            referencedRelation: "usage_events"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "token_ledger_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      uploads: {
        Row: {
          blob_url: string
          created_at: string
          expires_at: string
          id: string
          mime_type: string
          size_bytes: number
          user_id: string
        }
        ComputedFields: never
        Insert: {
          blob_url: string
          created_at?: string
          expires_at: string
          id?: string
          mime_type: string
          size_bytes: number
          user_id: string
        }
        Update: {
          blob_url?: string
          created_at?: string
          expires_at?: string
          id?: string
          mime_type?: string
          size_bytes?: number
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "uploads_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      usage_events: {
        Row: {
          cost_usd: number | null
          created_at: string
          firm_id: string | null
          id: string
          input_tokens: number
          message_id: string | null
          model: string
          output_tokens: number
          user_id: string
        }
        ComputedFields: never
        Insert: {
          cost_usd?: number | null
          created_at?: string
          firm_id?: string | null
          id?: string
          input_tokens?: number
          message_id?: string | null
          model: string
          output_tokens?: number
          user_id: string
        }
        Update: {
          cost_usd?: number | null
          created_at?: string
          firm_id?: string | null
          id?: string
          input_tokens?: number
          message_id?: string | null
          model?: string
          output_tokens?: number
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "usage_events_firm_id_fkey"
            columns: ["firm_id"]
            isOneToOne: false
            referencedRelation: "firms"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "usage_events_message_id_fkey"
            columns: ["message_id"]
            isOneToOne: false
            referencedRelation: "messages"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "usage_events_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      users: {
        Row: {
          created_at: string
          display_name: string | null
          email: string
          firm_id: string | null
          firm_role: string | null
          id: string
          locale: string
          monthly_token_limit: number | null
          name: string
          role: string
          used_points: number | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          display_name?: string | null
          email: string
          firm_id?: string | null
          firm_role?: string | null
          id: string
          locale?: string
          monthly_token_limit?: number | null
          name: string
          role?: string
          used_points?: number | null
        }
        Update: {
          created_at?: string
          display_name?: string | null
          email?: string
          firm_id?: string | null
          firm_role?: string | null
          id?: string
          locale?: string
          monthly_token_limit?: number | null
          name?: string
          role?: string
          used_points?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "users_firm_id_fkey"
            columns: ["firm_id"]
            isOneToOne: false
            referencedRelation: "firms"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: {
      token_balances: {
        Row: {
          balance: number | null
          firm_id: string | null
          last_change: string | null
          user_id: string | null
        }
        ComputedFields: never
        Relationships: [
          {
            foreignKeyName: "token_ledger_firm_id_fkey"
            columns: ["firm_id"]
            isOneToOne: false
            referencedRelation: "firms"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "token_ledger_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Functions: {
      has_staff_role: { Args: { r: string }; Returns: boolean }
      is_admin: { Args: Record<PropertyKey, never>; Returns: boolean }
      is_firm_owner: { Args: { f: string }; Returns: boolean }
      is_staff: { Args: Record<PropertyKey, never>; Returns: boolean }
      match_chunks: {
        Args: {
          filter_topic?: string
          match_count?: number
          match_threshold?: number
          query_embedding: string
        }
        Returns: {
          article_ref: string
          effective_from: string
          effective_to: string
          id: string
          similarity: number
          source_id: string
          text: string
          topic: string
        }[]
      }
    }
    Enums: {
      [_ in never]: never
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  TableName extends keyof (DefaultSchema["Tables"] & DefaultSchema["Views"]),
> = (DefaultSchema["Tables"] & DefaultSchema["Views"])[TableName] extends {
  Row: infer R
}
  ? R
  : never

export type TablesInsert<TableName extends keyof DefaultSchema["Tables"]> =
  DefaultSchema["Tables"][TableName] extends { Insert: infer I } ? I : never

export type TablesUpdate<TableName extends keyof DefaultSchema["Tables"]> =
  DefaultSchema["Tables"][TableName] extends { Update: infer U } ? U : never
