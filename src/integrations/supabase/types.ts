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
    PostgrestVersion: "14.18"
  }
  public: {
    Tables: {
      admin_invitations: {
        Row: {
          accepted_at: string | null
          created_at: string
          email: string
          full_name: string
          hospital_id: string
          id: string
          invited_by: string | null
          last_sent_at: string
          organization_id: string
          revoked_at: string | null
          revoked_by: string | null
          role_key: string
          send_count: number
          status: string
          updated_at: string
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          accepted_at?: string | null
          created_at?: string
          email: string
          full_name?: string
          hospital_id: string
          id?: string
          invited_by?: string | null
          last_sent_at?: string
          organization_id: string
          revoked_at?: string | null
          revoked_by?: string | null
          role_key: string
          send_count?: number
          status?: string
          updated_at?: string
          user_id?: string | null
        }
        Update: {
          accepted_at?: string | null
          created_at?: string
          email?: string
          full_name?: string
          hospital_id?: string
          id?: string
          invited_by?: string | null
          last_sent_at?: string
          organization_id?: string
          revoked_at?: string | null
          revoked_by?: string | null
          role_key?: string
          send_count?: number
          status?: string
          updated_at?: string
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "admin_invitations_hospital_id_fkey"
            columns: ["hospital_id"]
            isOneToOne: false
            referencedRelation: "hospitals"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "admin_invitations_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      admissions: {
        Row: {
          admission_date: string
          branch_id: string | null
          created_at: string
          created_by: string | null
          deleted_at: string | null
          department_id: string | null
          diagnosis: string | null
          discharge_date: string | null
          employee_code: string | null
          hospital_id: string
          id: string
          insurer_id: string | null
          ip_number: string | null
          member_id: string | null
          organization_id: string
          patient_id: string
          policy_holder_name: string | null
          policy_number: string | null
          policy_type: string | null
          status: string
          tpa_id: string | null
          treating_doctor: string | null
          treatment: string | null
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          admission_date: string
          branch_id?: string | null
          created_at?: string
          created_by?: string | null
          deleted_at?: string | null
          department_id?: string | null
          diagnosis?: string | null
          discharge_date?: string | null
          employee_code?: string | null
          hospital_id: string
          id?: string
          insurer_id?: string | null
          ip_number?: string | null
          member_id?: string | null
          organization_id: string
          patient_id: string
          policy_holder_name?: string | null
          policy_number?: string | null
          policy_type?: string | null
          status?: string
          tpa_id?: string | null
          treating_doctor?: string | null
          treatment?: string | null
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          admission_date?: string
          branch_id?: string | null
          created_at?: string
          created_by?: string | null
          deleted_at?: string | null
          department_id?: string | null
          diagnosis?: string | null
          discharge_date?: string | null
          employee_code?: string | null
          hospital_id?: string
          id?: string
          insurer_id?: string | null
          ip_number?: string | null
          member_id?: string | null
          organization_id?: string
          patient_id?: string
          policy_holder_name?: string | null
          policy_number?: string | null
          policy_type?: string | null
          status?: string
          tpa_id?: string | null
          treating_doctor?: string | null
          treatment?: string | null
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "admissions_branch_id_fkey"
            columns: ["branch_id"]
            isOneToOne: false
            referencedRelation: "branches"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "admissions_department_id_fkey"
            columns: ["department_id"]
            isOneToOne: false
            referencedRelation: "departments"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "admissions_hospital_id_fkey"
            columns: ["hospital_id"]
            isOneToOne: false
            referencedRelation: "hospitals"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "admissions_insurer_id_fkey"
            columns: ["insurer_id"]
            isOneToOne: false
            referencedRelation: "insurers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "admissions_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "admissions_patient_id_fkey"
            columns: ["patient_id"]
            isOneToOne: false
            referencedRelation: "patients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "admissions_tpa_id_fkey"
            columns: ["tpa_id"]
            isOneToOne: false
            referencedRelation: "tpas"
            referencedColumns: ["id"]
          },
        ]
      }
      ai_prompt_settings: {
        Row: {
          banned_phrases: string[]
          created_at: string
          feature_key: string
          hospital_id: string | null
          house_style: string
          id: string
          is_active: boolean
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          banned_phrases?: string[]
          created_at?: string
          feature_key: string
          hospital_id?: string | null
          house_style?: string
          id?: string
          is_active?: boolean
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          banned_phrases?: string[]
          created_at?: string
          feature_key?: string
          hospital_id?: string | null
          house_style?: string
          id?: string
          is_active?: boolean
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "ai_prompt_settings_hospital_id_fkey"
            columns: ["hospital_id"]
            isOneToOne: false
            referencedRelation: "hospitals"
            referencedColumns: ["id"]
          },
        ]
      }
      app_user_connections: {
        Row: {
          connection_key_ciphertext: string
          connector_id: string
          created_at: string
          email_address: string
          hospital_id: string
          id: string
          status: string
          updated_at: string
          updated_by: string
          user_id: string
          verified_at: string | null
        }
        ComputedFields: never
        Insert: {
          connection_key_ciphertext: string
          connector_id: string
          created_at?: string
          email_address: string
          hospital_id: string
          id?: string
          status?: string
          updated_at?: string
          updated_by: string
          user_id: string
          verified_at?: string | null
        }
        Update: {
          connection_key_ciphertext?: string
          connector_id?: string
          created_at?: string
          email_address?: string
          hospital_id?: string
          id?: string
          status?: string
          updated_at?: string
          updated_by?: string
          user_id?: string
          verified_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "app_user_connections_hospital_id_fkey"
            columns: ["hospital_id"]
            isOneToOne: false
            referencedRelation: "hospitals"
            referencedColumns: ["id"]
          },
        ]
      }
      audit_logs: {
        Row: {
          action: string
          actor_id: string | null
          actor_name: string | null
          branch_id: string | null
          created_at: string
          hospital_id: string | null
          id: string
          module: string
          new_value: Json | null
          old_value: Json | null
          organization_id: string | null
          record_id: string | null
          record_label: string | null
        }
        ComputedFields: never
        Insert: {
          action: string
          actor_id?: string | null
          actor_name?: string | null
          branch_id?: string | null
          created_at?: string
          hospital_id?: string | null
          id?: string
          module: string
          new_value?: Json | null
          old_value?: Json | null
          organization_id?: string | null
          record_id?: string | null
          record_label?: string | null
        }
        Update: {
          action?: string
          actor_id?: string | null
          actor_name?: string | null
          branch_id?: string | null
          created_at?: string
          hospital_id?: string | null
          id?: string
          module?: string
          new_value?: Json | null
          old_value?: Json | null
          organization_id?: string | null
          record_id?: string | null
          record_label?: string | null
        }
        Relationships: []
      }
      bank_receipts: {
        Row: {
          amount: number
          claim_id: string | null
          claim_payment_id: string | null
          created_at: string
          created_by: string | null
          hospital_id: string
          id: string
          match_method: string | null
          match_status: string
          matched_at: string | null
          matched_by: string | null
          narration: string | null
          organization_id: string
          payer_name: string | null
          receipt_date: string
          source_file: string | null
          updated_at: string
          updated_by: string | null
          utr_number: string | null
          variance: number | null
        }
        ComputedFields: never
        Insert: {
          amount: number
          claim_id?: string | null
          claim_payment_id?: string | null
          created_at?: string
          created_by?: string | null
          hospital_id: string
          id?: string
          match_method?: string | null
          match_status?: string
          matched_at?: string | null
          matched_by?: string | null
          narration?: string | null
          organization_id: string
          payer_name?: string | null
          receipt_date: string
          source_file?: string | null
          updated_at?: string
          updated_by?: string | null
          utr_number?: string | null
          variance?: number | null
        }
        Update: {
          amount?: number
          claim_id?: string | null
          claim_payment_id?: string | null
          created_at?: string
          created_by?: string | null
          hospital_id?: string
          id?: string
          match_method?: string | null
          match_status?: string
          matched_at?: string | null
          matched_by?: string | null
          narration?: string | null
          organization_id?: string
          payer_name?: string | null
          receipt_date?: string
          source_file?: string | null
          updated_at?: string
          updated_by?: string | null
          utr_number?: string | null
          variance?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "bank_receipts_claim_id_fkey"
            columns: ["claim_id"]
            isOneToOne: false
            referencedRelation: "claims"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "bank_receipts_claim_payment_id_fkey"
            columns: ["claim_payment_id"]
            isOneToOne: false
            referencedRelation: "claim_payments"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "bank_receipts_hospital_id_fkey"
            columns: ["hospital_id"]
            isOneToOne: false
            referencedRelation: "hospitals"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "bank_receipts_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      branches: {
        Row: {
          address: string | null
          city: string | null
          code: string
          created_at: string
          created_by: string | null
          deleted_at: string | null
          hospital_id: string
          id: string
          name: string
          organization_id: string
          state: string | null
          status: string
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          address?: string | null
          city?: string | null
          code: string
          created_at?: string
          created_by?: string | null
          deleted_at?: string | null
          hospital_id: string
          id?: string
          name: string
          organization_id: string
          state?: string | null
          status?: string
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          address?: string | null
          city?: string | null
          code?: string
          created_at?: string
          created_by?: string | null
          deleted_at?: string | null
          hospital_id?: string
          id?: string
          name?: string
          organization_id?: string
          state?: string | null
          status?: string
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "branches_hospital_id_fkey"
            columns: ["hospital_id"]
            isOneToOne: false
            referencedRelation: "hospitals"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "branches_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      claim_adjustments: {
        Row: {
          amount: number
          category: string
          claim_id: string
          created_at: string
          created_by: string
          hospital_id: string
          id: string
          organization_id: string
          reason: string
        }
        ComputedFields: never
        Insert: {
          amount: number
          category: string
          claim_id: string
          created_at?: string
          created_by: string
          hospital_id: string
          id?: string
          organization_id: string
          reason: string
        }
        Update: {
          amount?: number
          category?: string
          claim_id?: string
          created_at?: string
          created_by?: string
          hospital_id?: string
          id?: string
          organization_id?: string
          reason?: string
        }
        Relationships: [
          {
            foreignKeyName: "claim_adjustments_claim_id_fkey"
            columns: ["claim_id"]
            isOneToOne: false
            referencedRelation: "claims"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "claim_adjustments_hospital_id_fkey"
            columns: ["hospital_id"]
            isOneToOne: false
            referencedRelation: "hospitals"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "claim_adjustments_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      claim_couriers: {
        Row: {
          agency: string | null
          claim_id: string
          created_at: string
          created_by: string | null
          destination: string | null
          dispatch_date: string | null
          hospital_id: string
          id: string
          organization_id: string
          provider: string | null
          sender_name: string | null
          tracking_id: string | null
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          agency?: string | null
          claim_id: string
          created_at?: string
          created_by?: string | null
          destination?: string | null
          dispatch_date?: string | null
          hospital_id: string
          id?: string
          organization_id: string
          provider?: string | null
          sender_name?: string | null
          tracking_id?: string | null
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          agency?: string | null
          claim_id?: string
          created_at?: string
          created_by?: string | null
          destination?: string | null
          dispatch_date?: string | null
          hospital_id?: string
          id?: string
          organization_id?: string
          provider?: string | null
          sender_name?: string | null
          tracking_id?: string | null
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "claim_couriers_claim_id_fkey"
            columns: ["claim_id"]
            isOneToOne: false
            referencedRelation: "claims"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "claim_couriers_hospital_id_fkey"
            columns: ["hospital_id"]
            isOneToOne: false
            referencedRelation: "hospitals"
            referencedColumns: ["id"]
          },
        ]
      }
      claim_followups: {
        Row: {
          author_name: string | null
          channel: string
          claim_id: string
          commitment_amount: number | null
          commitment_date: string | null
          contact_name: string | null
          created_at: string
          created_by: string | null
          hospital_id: string
          id: string
          next_followup_at: string | null
          notes: string | null
          organization_id: string
          outcome: string
          spoc_id: string | null
        }
        ComputedFields: never
        Insert: {
          author_name?: string | null
          channel?: string
          claim_id: string
          commitment_amount?: number | null
          commitment_date?: string | null
          contact_name?: string | null
          created_at?: string
          created_by?: string | null
          hospital_id: string
          id?: string
          next_followup_at?: string | null
          notes?: string | null
          organization_id: string
          outcome: string
          spoc_id?: string | null
        }
        Update: {
          author_name?: string | null
          channel?: string
          claim_id?: string
          commitment_amount?: number | null
          commitment_date?: string | null
          contact_name?: string | null
          created_at?: string
          created_by?: string | null
          hospital_id?: string
          id?: string
          next_followup_at?: string | null
          notes?: string | null
          organization_id?: string
          outcome?: string
          spoc_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "claim_followups_claim_id_fkey"
            columns: ["claim_id"]
            isOneToOne: false
            referencedRelation: "claims"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "claim_followups_hospital_id_fkey"
            columns: ["hospital_id"]
            isOneToOne: false
            referencedRelation: "hospitals"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "claim_followups_spoc_id_fkey"
            columns: ["spoc_id"]
            isOneToOne: false
            referencedRelation: "tpa_spocs"
            referencedColumns: ["id"]
          },
        ]
      }
      claim_notes: {
        Row: {
          author_id: string | null
          author_name: string | null
          body: string
          claim_id: string
          created_at: string
          hospital_id: string
          id: string
          organization_id: string
        }
        ComputedFields: never
        Insert: {
          author_id?: string | null
          author_name?: string | null
          body: string
          claim_id: string
          created_at?: string
          hospital_id: string
          id?: string
          organization_id: string
        }
        Update: {
          author_id?: string | null
          author_name?: string | null
          body?: string
          claim_id?: string
          created_at?: string
          hospital_id?: string
          id?: string
          organization_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "claim_notes_claim_id_fkey"
            columns: ["claim_id"]
            isOneToOne: false
            referencedRelation: "claims"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "claim_notes_hospital_id_fkey"
            columns: ["hospital_id"]
            isOneToOne: false
            referencedRelation: "hospitals"
            referencedColumns: ["id"]
          },
        ]
      }
      claim_payments: {
        Row: {
          amount: number
          bank_receipt_id: string | null
          claim_id: string
          created_at: string
          created_by: string | null
          hospital_id: string
          id: string
          organization_id: string
          payment_date: string | null
          receipt_no: string | null
          tds_amount: number
          updated_at: string
          updated_by: string | null
          utr_number: string | null
        }
        ComputedFields: never
        Insert: {
          amount?: number
          bank_receipt_id?: string | null
          claim_id: string
          created_at?: string
          created_by?: string | null
          hospital_id: string
          id?: string
          organization_id: string
          payment_date?: string | null
          receipt_no?: string | null
          tds_amount?: number
          updated_at?: string
          updated_by?: string | null
          utr_number?: string | null
        }
        Update: {
          amount?: number
          bank_receipt_id?: string | null
          claim_id?: string
          created_at?: string
          created_by?: string | null
          hospital_id?: string
          id?: string
          organization_id?: string
          payment_date?: string | null
          receipt_no?: string | null
          tds_amount?: number
          updated_at?: string
          updated_by?: string | null
          utr_number?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "claim_payments_bank_receipt_id_fkey"
            columns: ["bank_receipt_id"]
            isOneToOne: false
            referencedRelation: "bank_receipts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "claim_payments_claim_id_fkey"
            columns: ["claim_id"]
            isOneToOne: false
            referencedRelation: "claims"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "claim_payments_hospital_id_fkey"
            columns: ["hospital_id"]
            isOneToOne: false
            referencedRelation: "hospitals"
            referencedColumns: ["id"]
          },
        ]
      }
      claim_queries: {
        Row: {
          category: string
          claim_id: string
          created_at: string
          created_by: string | null
          cycle_number: number
          due_at: string | null
          hospital_id: string
          id: string
          organization_id: string
          query_text: string
          raised_at: string
          replied_at: string | null
          replied_by: string | null
          reply_text: string | null
          status: string
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          category?: string
          claim_id: string
          created_at?: string
          created_by?: string | null
          cycle_number?: number
          due_at?: string | null
          hospital_id: string
          id?: string
          organization_id: string
          query_text: string
          raised_at?: string
          replied_at?: string | null
          replied_by?: string | null
          reply_text?: string | null
          status?: string
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          category?: string
          claim_id?: string
          created_at?: string
          created_by?: string | null
          cycle_number?: number
          due_at?: string | null
          hospital_id?: string
          id?: string
          organization_id?: string
          query_text?: string
          raised_at?: string
          replied_at?: string | null
          replied_by?: string | null
          reply_text?: string | null
          status?: string
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "claim_queries_claim_id_fkey"
            columns: ["claim_id"]
            isOneToOne: false
            referencedRelation: "claims"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "claim_queries_hospital_id_fkey"
            columns: ["hospital_id"]
            isOneToOne: false
            referencedRelation: "hospitals"
            referencedColumns: ["id"]
          },
        ]
      }
      claim_status_history: {
        Row: {
          actor_id: string | null
          actor_name: string | null
          claim_id: string
          created_at: string
          from_status: string | null
          hospital_id: string
          id: string
          note: string | null
          organization_id: string
          to_status: string
        }
        ComputedFields: never
        Insert: {
          actor_id?: string | null
          actor_name?: string | null
          claim_id: string
          created_at?: string
          from_status?: string | null
          hospital_id: string
          id?: string
          note?: string | null
          organization_id: string
          to_status: string
        }
        Update: {
          actor_id?: string | null
          actor_name?: string | null
          claim_id?: string
          created_at?: string
          from_status?: string | null
          hospital_id?: string
          id?: string
          note?: string | null
          organization_id?: string
          to_status?: string
        }
        Relationships: [
          {
            foreignKeyName: "claim_status_history_claim_id_fkey"
            columns: ["claim_id"]
            isOneToOne: false
            referencedRelation: "claims"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "claim_status_history_hospital_id_fkey"
            columns: ["hospital_id"]
            isOneToOne: false
            referencedRelation: "hospitals"
            referencedColumns: ["id"]
          },
        ]
      }
      claim_submissions: {
        Row: {
          acknowledgement_ref: string
          channel: string
          claim_id: string
          courier_name: string | null
          created_at: string
          created_by: string
          hospital_id: string
          id: string
          notes: string | null
          organization_id: string
          original_file_name: string
          proof_bucket: string
          proof_mime_type: string
          proof_path: string
          proof_size_bytes: number
          received_by: string | null
          submitted_at: string
        }
        ComputedFields: never
        Insert: {
          acknowledgement_ref: string
          channel: string
          claim_id: string
          courier_name?: string | null
          created_at?: string
          created_by: string
          hospital_id: string
          id?: string
          notes?: string | null
          organization_id: string
          original_file_name: string
          proof_bucket?: string
          proof_mime_type: string
          proof_path: string
          proof_size_bytes: number
          received_by?: string | null
          submitted_at: string
        }
        Update: {
          acknowledgement_ref?: string
          channel?: string
          claim_id?: string
          courier_name?: string | null
          created_at?: string
          created_by?: string
          hospital_id?: string
          id?: string
          notes?: string | null
          organization_id?: string
          original_file_name?: string
          proof_bucket?: string
          proof_mime_type?: string
          proof_path?: string
          proof_size_bytes?: number
          received_by?: string | null
          submitted_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "claim_submissions_claim_id_fkey"
            columns: ["claim_id"]
            isOneToOne: false
            referencedRelation: "claims"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "claim_submissions_hospital_id_fkey"
            columns: ["hospital_id"]
            isOneToOne: false
            referencedRelation: "hospitals"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "claim_submissions_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      claims: {
        Row: {
          adjusted_amount: number
          admission_id: string
          approved_amount: number
          assigned_to: string | null
          branch_id: string | null
          case_ref_id: string | null
          claim_code: string
          claim_date: string
          claimed_amount: number
          copay: number
          created_at: string
          created_by: string | null
          deleted_at: string | null
          document_submitted_at: string | null
          escalation_level: number
          external_claim_no: string | null
          hospital_discount: number
          hospital_id: string
          id: string
          initial_claim_no: string | null
          insurer_comments: string | null
          invoice_number: string | null
          last_status_at: string
          next_followup_at: string | null
          organization_id: string
          patient_id: string
          patient_paid: number
          payment_date: string | null
          priority: string
          readiness_gaps: NonNullable<Json>
          readiness_score: number
          reconciled: boolean
          scheme_checklist: Json | null
          settled_amount: number
          short_payment: number | null
          shortfall_amount: number
          sla_due_at: string | null
          sla_process: string | null
          status: string
          tds_amount: number
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          adjusted_amount?: number
          admission_id: string
          approved_amount?: number
          assigned_to?: string | null
          branch_id?: string | null
          case_ref_id?: string | null
          claim_code?: string
          claim_date?: string
          claimed_amount?: number
          copay?: number
          created_at?: string
          created_by?: string | null
          deleted_at?: string | null
          document_submitted_at?: string | null
          escalation_level?: number
          external_claim_no?: string | null
          hospital_discount?: number
          hospital_id: string
          id?: string
          initial_claim_no?: string | null
          insurer_comments?: string | null
          invoice_number?: string | null
          last_status_at?: string
          next_followup_at?: string | null
          organization_id: string
          patient_id: string
          patient_paid?: number
          payment_date?: string | null
          priority?: string
          readiness_gaps?: NonNullable<Json>
          readiness_score?: number
          reconciled?: boolean
          scheme_checklist?: Json | null
          settled_amount?: number
          short_payment?: never
          shortfall_amount?: number
          sla_due_at?: string | null
          sla_process?: string | null
          status?: string
          tds_amount?: number
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          adjusted_amount?: number
          admission_id?: string
          approved_amount?: number
          assigned_to?: string | null
          branch_id?: string | null
          case_ref_id?: string | null
          claim_code?: string
          claim_date?: string
          claimed_amount?: number
          copay?: number
          created_at?: string
          created_by?: string | null
          deleted_at?: string | null
          document_submitted_at?: string | null
          escalation_level?: number
          external_claim_no?: string | null
          hospital_discount?: number
          hospital_id?: string
          id?: string
          initial_claim_no?: string | null
          insurer_comments?: string | null
          invoice_number?: string | null
          last_status_at?: string
          next_followup_at?: string | null
          organization_id?: string
          patient_id?: string
          patient_paid?: number
          payment_date?: string | null
          priority?: string
          readiness_gaps?: NonNullable<Json>
          readiness_score?: number
          reconciled?: boolean
          scheme_checklist?: Json | null
          settled_amount?: number
          short_payment?: never
          shortfall_amount?: number
          sla_due_at?: string | null
          sla_process?: string | null
          status?: string
          tds_amount?: number
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "claims_admission_id_fkey"
            columns: ["admission_id"]
            isOneToOne: false
            referencedRelation: "admissions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "claims_assigned_to_fkey"
            columns: ["assigned_to"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "claims_branch_id_fkey"
            columns: ["branch_id"]
            isOneToOne: false
            referencedRelation: "branches"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "claims_hospital_id_fkey"
            columns: ["hospital_id"]
            isOneToOne: false
            referencedRelation: "hospitals"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "claims_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "claims_patient_id_fkey"
            columns: ["patient_id"]
            isOneToOne: false
            referencedRelation: "patients"
            referencedColumns: ["id"]
          },
        ]
      }
      communication_templates: {
        Row: {
          body: string
          category: string
          created_at: string
          hospital_id: string | null
          id: string
          is_active: boolean
          name: string
          subject: string
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          body: string
          category?: string
          created_at?: string
          hospital_id?: string | null
          id?: string
          is_active?: boolean
          name: string
          subject?: string
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          body?: string
          category?: string
          created_at?: string
          hospital_id?: string | null
          id?: string
          is_active?: boolean
          name?: string
          subject?: string
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "communication_templates_hospital_id_fkey"
            columns: ["hospital_id"]
            isOneToOne: false
            referencedRelation: "hospitals"
            referencedColumns: ["id"]
          },
        ]
      }
      denials: {
        Row: {
          amount: number
          appeal_submitted_at: string | null
          category: string
          claim_id: string
          closed_at: string | null
          created_at: string
          created_by: string | null
          hospital_id: string
          id: string
          kind: string
          organization_id: string
          owner_id: string | null
          reason: string | null
          recovered_amount: number
          resolution_note: string | null
          status: string
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          amount?: number
          appeal_submitted_at?: string | null
          category?: string
          claim_id: string
          closed_at?: string | null
          created_at?: string
          created_by?: string | null
          hospital_id: string
          id?: string
          kind?: string
          organization_id: string
          owner_id?: string | null
          reason?: string | null
          recovered_amount?: number
          resolution_note?: string | null
          status?: string
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          amount?: number
          appeal_submitted_at?: string | null
          category?: string
          claim_id?: string
          closed_at?: string | null
          created_at?: string
          created_by?: string | null
          hospital_id?: string
          id?: string
          kind?: string
          organization_id?: string
          owner_id?: string | null
          reason?: string | null
          recovered_amount?: number
          resolution_note?: string | null
          status?: string
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "denials_claim_id_fkey"
            columns: ["claim_id"]
            isOneToOne: false
            referencedRelation: "claims"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "denials_hospital_id_fkey"
            columns: ["hospital_id"]
            isOneToOne: false
            referencedRelation: "hospitals"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "denials_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "denials_owner_id_fkey"
            columns: ["owner_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      departments: {
        Row: {
          branch_id: string | null
          code: string
          created_at: string
          created_by: string | null
          deleted_at: string | null
          dept_type: string
          hospital_id: string
          id: string
          name: string
          organization_id: string
          status: string
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          branch_id?: string | null
          code: string
          created_at?: string
          created_by?: string | null
          deleted_at?: string | null
          dept_type?: string
          hospital_id: string
          id?: string
          name: string
          organization_id: string
          status?: string
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          branch_id?: string | null
          code?: string
          created_at?: string
          created_by?: string | null
          deleted_at?: string | null
          dept_type?: string
          hospital_id?: string
          id?: string
          name?: string
          organization_id?: string
          status?: string
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "departments_branch_id_fkey"
            columns: ["branch_id"]
            isOneToOne: false
            referencedRelation: "branches"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "departments_hospital_id_fkey"
            columns: ["hospital_id"]
            isOneToOne: false
            referencedRelation: "hospitals"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "departments_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      email_claim_matches: {
        Row: {
          claim_id: string
          created_at: string
          email_id: string
          hospital_id: string
          id: string
          identifier_type: string
          identifier_value: string
          match_method: string
          organization_id: string
        }
        ComputedFields: never
        Insert: {
          claim_id: string
          created_at?: string
          email_id: string
          hospital_id: string
          id?: string
          identifier_type: string
          identifier_value: string
          match_method?: string
          organization_id: string
        }
        Update: {
          claim_id?: string
          created_at?: string
          email_id?: string
          hospital_id?: string
          id?: string
          identifier_type?: string
          identifier_value?: string
          match_method?: string
          organization_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "email_claim_matches_claim_id_fkey"
            columns: ["claim_id"]
            isOneToOne: false
            referencedRelation: "claims"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "email_claim_matches_email_id_hospital_id_organization_id_fkey"
            columns: ["email_id", "hospital_id", "organization_id"]
            isOneToOne: false
            referencedRelation: "inbound_emails"
            referencedColumns: ["id", "hospital_id", "organization_id"]
          },
          {
            foreignKeyName: "email_claim_matches_hospital_id_fkey"
            columns: ["hospital_id"]
            isOneToOne: false
            referencedRelation: "hospitals"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "email_claim_matches_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      email_parsed_events: {
        Row: {
          applied_at: string | null
          applied_changes: Json | null
          claim_id: string | null
          confidence: string
          created_at: string
          email_id: string
          event_key: string
          event_type: string
          evidence_text: string
          hospital_id: string
          id: string
          match_id: string | null
          organization_id: string
          parser_version: string
          proposed_changes: NonNullable<Json>
          review_note: string | null
          review_status: string
          reviewed_at: string | null
          reviewed_by: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          applied_at?: string | null
          applied_changes?: Json | null
          claim_id?: string | null
          confidence?: string
          created_at?: string
          email_id: string
          event_key?: string
          event_type?: string
          evidence_text?: string
          hospital_id: string
          id?: string
          match_id?: string | null
          organization_id: string
          parser_version?: string
          proposed_changes?: NonNullable<Json>
          review_note?: string | null
          review_status?: string
          reviewed_at?: string | null
          reviewed_by?: string | null
          updated_at?: string
        }
        Update: {
          applied_at?: string | null
          applied_changes?: Json | null
          claim_id?: string | null
          confidence?: string
          created_at?: string
          email_id?: string
          event_key?: string
          event_type?: string
          evidence_text?: string
          hospital_id?: string
          id?: string
          match_id?: string | null
          organization_id?: string
          parser_version?: string
          proposed_changes?: NonNullable<Json>
          review_note?: string | null
          review_status?: string
          reviewed_at?: string | null
          reviewed_by?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "email_parsed_events_email_id_hospital_id_organization_id_fkey"
            columns: ["email_id", "hospital_id", "organization_id"]
            isOneToOne: false
            referencedRelation: "inbound_emails"
            referencedColumns: ["id", "hospital_id", "organization_id"]
          },
          {
            foreignKeyName: "email_parsed_events_hospital_id_fkey"
            columns: ["hospital_id"]
            isOneToOne: false
            referencedRelation: "hospitals"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "email_parsed_events_match_id_email_id_claim_id_hospital_id_fkey"
            columns: [
              "match_id",
              "email_id",
              "claim_id",
              "hospital_id",
              "organization_id",
            ]
            isOneToOne: false
            referencedRelation: "email_claim_matches"
            referencedColumns: [
              "id",
              "email_id",
              "claim_id",
              "hospital_id",
              "organization_id",
            ]
          },
          {
            foreignKeyName: "email_parsed_events_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "email_parsed_events_reviewed_by_fkey"
            columns: ["reviewed_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      engine_runs: {
        Row: {
          finished_at: string | null
          id: string
          started_at: string
          stats: NonNullable<Json>
          triggered_by: string | null
        }
        ComputedFields: never
        Insert: {
          finished_at?: string | null
          id?: string
          started_at?: string
          stats?: NonNullable<Json>
          triggered_by?: string | null
        }
        Update: {
          finished_at?: string | null
          id?: string
          started_at?: string
          stats?: NonNullable<Json>
          triggered_by?: string | null
        }
        Relationships: []
      }
      escalations: {
        Row: {
          claim_id: string | null
          created_at: string
          created_by: string | null
          hospital_id: string
          id: string
          level: number
          notified_roles: string[]
          organization_id: string
          reason: string
          resolution_note: string | null
          resolved_at: string | null
          resolved_by: string | null
          rule_id: string | null
          spoc_id: string | null
          status: string
          task_id: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          claim_id?: string | null
          created_at?: string
          created_by?: string | null
          hospital_id: string
          id?: string
          level?: number
          notified_roles?: string[]
          organization_id: string
          reason: string
          resolution_note?: string | null
          resolved_at?: string | null
          resolved_by?: string | null
          rule_id?: string | null
          spoc_id?: string | null
          status?: string
          task_id?: string | null
          updated_at?: string
        }
        Update: {
          claim_id?: string | null
          created_at?: string
          created_by?: string | null
          hospital_id?: string
          id?: string
          level?: number
          notified_roles?: string[]
          organization_id?: string
          reason?: string
          resolution_note?: string | null
          resolved_at?: string | null
          resolved_by?: string | null
          rule_id?: string | null
          spoc_id?: string | null
          status?: string
          task_id?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "escalations_claim_id_fkey"
            columns: ["claim_id"]
            isOneToOne: false
            referencedRelation: "claims"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "escalations_hospital_id_fkey"
            columns: ["hospital_id"]
            isOneToOne: false
            referencedRelation: "hospitals"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "escalations_rule_id_fkey"
            columns: ["rule_id"]
            isOneToOne: false
            referencedRelation: "reminder_rules"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "escalations_spoc_id_fkey"
            columns: ["spoc_id"]
            isOneToOne: false
            referencedRelation: "tpa_spocs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "escalations_task_id_fkey"
            columns: ["task_id"]
            isOneToOne: false
            referencedRelation: "tasks"
            referencedColumns: ["id"]
          },
        ]
      }
      hospital_groups: {
        Row: {
          code: string
          created_at: string
          created_by: string | null
          deleted_at: string | null
          headquarters_city: string | null
          id: string
          name: string
          organization_id: string
          status: string
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          code: string
          created_at?: string
          created_by?: string | null
          deleted_at?: string | null
          headquarters_city?: string | null
          id?: string
          name: string
          organization_id: string
          status?: string
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          code?: string
          created_at?: string
          created_by?: string | null
          deleted_at?: string | null
          headquarters_city?: string | null
          id?: string
          name?: string
          organization_id?: string
          status?: string
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "hospital_groups_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      hospital_role_permissions: {
        Row: {
          allowed: boolean
          created_at: string
          created_by: string | null
          hospital_id: string
          id: string
          organization_id: string
          permission_id: string
          role_id: string
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          allowed: boolean
          created_at?: string
          created_by?: string | null
          hospital_id: string
          id?: string
          organization_id: string
          permission_id: string
          role_id: string
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          allowed?: boolean
          created_at?: string
          created_by?: string | null
          hospital_id?: string
          id?: string
          organization_id?: string
          permission_id?: string
          role_id?: string
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "hospital_role_permissions_hospital_id_fkey"
            columns: ["hospital_id"]
            isOneToOne: false
            referencedRelation: "hospitals"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "hospital_role_permissions_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "hospital_role_permissions_permission_id_fkey"
            columns: ["permission_id"]
            isOneToOne: false
            referencedRelation: "permissions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "hospital_role_permissions_role_id_fkey"
            columns: ["role_id"]
            isOneToOne: false
            referencedRelation: "roles"
            referencedColumns: ["id"]
          },
        ]
      }
      hospitals: {
        Row: {
          bed_count: number | null
          city: string | null
          code: string
          created_at: string
          created_by: string | null
          deleted_at: string | null
          go_live_date: string | null
          hospital_group_id: string | null
          id: string
          name: string
          organization_id: string
          rohini_id: string | null
          state: string | null
          status: string
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          bed_count?: number | null
          city?: string | null
          code: string
          created_at?: string
          created_by?: string | null
          deleted_at?: string | null
          go_live_date?: string | null
          hospital_group_id?: string | null
          id?: string
          name: string
          organization_id: string
          rohini_id?: string | null
          state?: string | null
          status?: string
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          bed_count?: number | null
          city?: string | null
          code?: string
          created_at?: string
          created_by?: string | null
          deleted_at?: string | null
          go_live_date?: string | null
          hospital_group_id?: string | null
          id?: string
          name?: string
          organization_id?: string
          rohini_id?: string | null
          state?: string | null
          status?: string
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "hospitals_hospital_group_id_fkey"
            columns: ["hospital_group_id"]
            isOneToOne: false
            referencedRelation: "hospital_groups"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "hospitals_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      import_job_rows: {
        Row: {
          claim_id: string | null
          created_at: string
          errors: NonNullable<Json>
          id: string
          job_id: string
          organization_id: string
          row_number: number
          status: string
        }
        ComputedFields: never
        Insert: {
          claim_id?: string | null
          created_at?: string
          errors?: NonNullable<Json>
          id?: string
          job_id: string
          organization_id: string
          row_number: number
          status: string
        }
        Update: {
          claim_id?: string | null
          created_at?: string
          errors?: NonNullable<Json>
          id?: string
          job_id?: string
          organization_id?: string
          row_number?: number
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "import_job_rows_claim_id_fkey"
            columns: ["claim_id"]
            isOneToOne: false
            referencedRelation: "claims"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "import_job_rows_job_id_fkey"
            columns: ["job_id"]
            isOneToOne: false
            referencedRelation: "import_jobs"
            referencedColumns: ["id"]
          },
        ]
      }
      import_jobs: {
        Row: {
          completed_at: string | null
          created_at: string
          created_by: string | null
          created_rows: number
          error_rows: number
          file_name: string
          hospital_id: string | null
          id: string
          import_type: string
          organization_id: string
          status: string
          total_rows: number
          updated_at: string
          updated_rows: number
          valid_rows: number
        }
        ComputedFields: never
        Insert: {
          completed_at?: string | null
          created_at?: string
          created_by?: string | null
          created_rows?: number
          error_rows?: number
          file_name: string
          hospital_id?: string | null
          id?: string
          import_type?: string
          organization_id: string
          status?: string
          total_rows?: number
          updated_at?: string
          updated_rows?: number
          valid_rows?: number
        }
        Update: {
          completed_at?: string | null
          created_at?: string
          created_by?: string | null
          created_rows?: number
          error_rows?: number
          file_name?: string
          hospital_id?: string | null
          id?: string
          import_type?: string
          organization_id?: string
          status?: string
          total_rows?: number
          updated_at?: string
          updated_rows?: number
          valid_rows?: number
        }
        Relationships: [
          {
            foreignKeyName: "import_jobs_hospital_id_fkey"
            columns: ["hospital_id"]
            isOneToOne: false
            referencedRelation: "hospitals"
            referencedColumns: ["id"]
          },
        ]
      }
      inbound_email_attachments: {
        Row: {
          created_at: string
          email_id: string
          extracted_text: string | null
          extraction_status: string
          file_name: string
          hospital_id: string
          id: string
          mime_type: string
          organization_id: string
          provider_attachment_id: string
          sha256: string | null
          size_bytes: number
          storage_bucket: string
          storage_path: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          email_id: string
          extracted_text?: string | null
          extraction_status?: string
          file_name: string
          hospital_id: string
          id?: string
          mime_type: string
          organization_id: string
          provider_attachment_id: string
          sha256?: string | null
          size_bytes?: number
          storage_bucket?: string
          storage_path: string
        }
        Update: {
          created_at?: string
          email_id?: string
          extracted_text?: string | null
          extraction_status?: string
          file_name?: string
          hospital_id?: string
          id?: string
          mime_type?: string
          organization_id?: string
          provider_attachment_id?: string
          sha256?: string | null
          size_bytes?: number
          storage_bucket?: string
          storage_path?: string
        }
        Relationships: [
          {
            foreignKeyName: "inbound_email_attachments_email_id_hospital_id_organizatio_fkey"
            columns: ["email_id", "hospital_id", "organization_id"]
            isOneToOne: false
            referencedRelation: "inbound_emails"
            referencedColumns: ["id", "hospital_id", "organization_id"]
          },
          {
            foreignKeyName: "inbound_email_attachments_hospital_id_fkey"
            columns: ["hospital_id"]
            isOneToOne: false
            referencedRelation: "hospitals"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "inbound_email_attachments_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      inbound_emails: {
        Row: {
          body_html: string | null
          body_text: string
          cc_addresses: string[]
          created_at: string
          folder_id: string | null
          folder_name: string | null
          hospital_id: string
          id: string
          internet_message_id: string | null
          mailbox_connection_id: string
          organization_id: string
          parsed_at: string | null
          processing_error: string | null
          processing_status: string
          provider: string
          provider_message_id: string
          received_at: string
          sender_email: string
          sender_name: string | null
          subject: string
          thread_id: string | null
          to_addresses: string[]
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          body_html?: string | null
          body_text?: string
          cc_addresses?: string[]
          created_at?: string
          folder_id?: string | null
          folder_name?: string | null
          hospital_id: string
          id?: string
          internet_message_id?: string | null
          mailbox_connection_id: string
          organization_id: string
          parsed_at?: string | null
          processing_error?: string | null
          processing_status?: string
          provider: string
          provider_message_id: string
          received_at: string
          sender_email: string
          sender_name?: string | null
          subject?: string
          thread_id?: string | null
          to_addresses?: string[]
          updated_at?: string
        }
        Update: {
          body_html?: string | null
          body_text?: string
          cc_addresses?: string[]
          created_at?: string
          folder_id?: string | null
          folder_name?: string | null
          hospital_id?: string
          id?: string
          internet_message_id?: string | null
          mailbox_connection_id?: string
          organization_id?: string
          parsed_at?: string | null
          processing_error?: string | null
          processing_status?: string
          provider?: string
          provider_message_id?: string
          received_at?: string
          sender_email?: string
          sender_name?: string | null
          subject?: string
          thread_id?: string | null
          to_addresses?: string[]
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "inbound_emails_hospital_id_fkey"
            columns: ["hospital_id"]
            isOneToOne: false
            referencedRelation: "hospitals"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "inbound_emails_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      insurers: {
        Row: {
          aliases: string[]
          created_at: string
          created_by: string | null
          deleted_at: string | null
          escalation_email: string | null
          id: string
          insurer_type: string
          name: string
          organization_id: string
          payer_code: string
          portal_url: string | null
          preferred_channel: string
          relationship_notes: string | null
          status: string
          support_email: string | null
          support_phone: string | null
          target_payment_days: number | null
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          aliases?: string[]
          created_at?: string
          created_by?: string | null
          deleted_at?: string | null
          escalation_email?: string | null
          id?: string
          insurer_type?: string
          name: string
          organization_id: string
          payer_code: string
          portal_url?: string | null
          preferred_channel?: string
          relationship_notes?: string | null
          status?: string
          support_email?: string | null
          support_phone?: string | null
          target_payment_days?: number | null
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          aliases?: string[]
          created_at?: string
          created_by?: string | null
          deleted_at?: string | null
          escalation_email?: string | null
          id?: string
          insurer_type?: string
          name?: string
          organization_id?: string
          payer_code?: string
          portal_url?: string | null
          preferred_channel?: string
          relationship_notes?: string | null
          status?: string
          support_email?: string | null
          support_phone?: string | null
          target_payment_days?: number | null
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "insurers_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      mailbox_oauth_intents: {
        Row: {
          connector_id: string
          consumed_at: string | null
          created_at: string
          expires_at: string
          hospital_id: string
          nonce_hash: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          connector_id: string
          consumed_at?: string | null
          created_at?: string
          expires_at: string
          hospital_id: string
          nonce_hash: string
          user_id: string
        }
        Update: {
          connector_id?: string
          consumed_at?: string | null
          created_at?: string
          expires_at?: string
          hospital_id?: string
          nonce_hash?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "mailbox_oauth_intents_hospital_id_fkey"
            columns: ["hospital_id"]
            isOneToOne: false
            referencedRelation: "hospitals"
            referencedColumns: ["id"]
          },
        ]
      }
      mailbox_sync_settings: {
        Row: {
          auto_sync: boolean
          created_at: string
          folder_watermarks: NonNullable<Json>
          folders: NonNullable<Json>
          hospital_id: string
          id: string
          last_run_at: string | null
          last_run_status: string | null
          last_run_summary: string | null
          organization_id: string
          provider: string
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          auto_sync?: boolean
          created_at?: string
          folder_watermarks?: NonNullable<Json>
          folders?: NonNullable<Json>
          hospital_id: string
          id?: string
          last_run_at?: string | null
          last_run_status?: string | null
          last_run_summary?: string | null
          organization_id: string
          provider: string
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          auto_sync?: boolean
          created_at?: string
          folder_watermarks?: NonNullable<Json>
          folders?: NonNullable<Json>
          hospital_id?: string
          id?: string
          last_run_at?: string | null
          last_run_status?: string | null
          last_run_summary?: string | null
          organization_id?: string
          provider?: string
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "mailbox_sync_settings_hospital_id_fkey"
            columns: ["hospital_id"]
            isOneToOne: false
            referencedRelation: "hospitals"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "mailbox_sync_settings_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      master_list_items: {
        Row: {
          code: string
          created_at: string
          created_by: string | null
          hospital_id: string | null
          id: string
          is_active: boolean
          label: string
          list_id: string
          metadata: NonNullable<Json>
          organization_id: string | null
          sort_order: number
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          code: string
          created_at?: string
          created_by?: string | null
          hospital_id?: string | null
          id?: string
          is_active?: boolean
          label: string
          list_id: string
          metadata?: NonNullable<Json>
          organization_id?: string | null
          sort_order?: number
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          code?: string
          created_at?: string
          created_by?: string | null
          hospital_id?: string | null
          id?: string
          is_active?: boolean
          label?: string
          list_id?: string
          metadata?: NonNullable<Json>
          organization_id?: string | null
          sort_order?: number
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "master_list_items_hospital_id_fkey"
            columns: ["hospital_id"]
            isOneToOne: false
            referencedRelation: "hospitals"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "master_list_items_list_id_fkey"
            columns: ["list_id"]
            isOneToOne: false
            referencedRelation: "master_lists"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "master_list_items_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      master_lists: {
        Row: {
          created_at: string
          description: string | null
          id: string
          key: string
          name: string
          organization_id: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          description?: string | null
          id?: string
          key: string
          name: string
          organization_id?: string | null
          updated_at?: string
        }
        Update: {
          created_at?: string
          description?: string | null
          id?: string
          key?: string
          name?: string
          organization_id?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "master_lists_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      notifications: {
        Row: {
          body: string | null
          branch_id: string | null
          broadcast_id: string | null
          category: string
          created_at: string
          hospital_id: string | null
          id: string
          link_to: string | null
          organization_id: string | null
          read_at: string | null
          severity: string
          title: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          body?: string | null
          branch_id?: string | null
          broadcast_id?: string | null
          category?: string
          created_at?: string
          hospital_id?: string | null
          id?: string
          link_to?: string | null
          organization_id?: string | null
          read_at?: string | null
          severity?: string
          title: string
          user_id: string
        }
        Update: {
          body?: string | null
          branch_id?: string | null
          broadcast_id?: string | null
          category?: string
          created_at?: string
          hospital_id?: string | null
          id?: string
          link_to?: string | null
          organization_id?: string | null
          read_at?: string | null
          severity?: string
          title?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "notifications_branch_id_fkey"
            columns: ["branch_id"]
            isOneToOne: false
            referencedRelation: "branches"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "notifications_broadcast_id_fkey"
            columns: ["broadcast_id"]
            isOneToOne: false
            referencedRelation: "platform_broadcasts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "notifications_hospital_id_fkey"
            columns: ["hospital_id"]
            isOneToOne: false
            referencedRelation: "hospitals"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "notifications_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "notifications_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      onboarding_checklists: {
        Row: {
          created_at: string
          hospital_id: string
          id: string
          organization_id: string
          status: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          hospital_id: string
          id?: string
          organization_id: string
          status?: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          hospital_id?: string
          id?: string
          organization_id?: string
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "onboarding_checklists_hospital_id_fkey"
            columns: ["hospital_id"]
            isOneToOne: true
            referencedRelation: "hospitals"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "onboarding_checklists_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      onboarding_steps: {
        Row: {
          checklist_id: string
          completed_at: string | null
          completed_by: string | null
          created_at: string
          hospital_id: string
          id: string
          notes: string | null
          organization_id: string
          sort_order: number
          status: string
          step_key: string
          title: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          checklist_id: string
          completed_at?: string | null
          completed_by?: string | null
          created_at?: string
          hospital_id: string
          id?: string
          notes?: string | null
          organization_id: string
          sort_order?: number
          status?: string
          step_key: string
          title: string
          updated_at?: string
        }
        Update: {
          checklist_id?: string
          completed_at?: string | null
          completed_by?: string | null
          created_at?: string
          hospital_id?: string
          id?: string
          notes?: string | null
          organization_id?: string
          sort_order?: number
          status?: string
          step_key?: string
          title?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "onboarding_steps_checklist_id_fkey"
            columns: ["checklist_id"]
            isOneToOne: false
            referencedRelation: "onboarding_checklists"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "onboarding_steps_hospital_id_fkey"
            columns: ["hospital_id"]
            isOneToOne: false
            referencedRelation: "hospitals"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "onboarding_steps_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      organizations: {
        Row: {
          code: string
          created_at: string
          created_by: string | null
          deleted_at: string | null
          id: string
          name: string
          org_type: string
          status: string
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          code: string
          created_at?: string
          created_by?: string | null
          deleted_at?: string | null
          id?: string
          name: string
          org_type?: string
          status?: string
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          code?: string
          created_at?: string
          created_by?: string | null
          deleted_at?: string | null
          id?: string
          name?: string
          org_type?: string
          status?: string
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: []
      }
      outbound_messages: {
        Row: {
          body: string
          body_sha256: string
          channel: string
          claim_code: string | null
          claim_id: string | null
          created_at: string
          created_by: string
          hospital_id: string
          id: string
          organization_id: string
          recipient: string
          subject: string
          template_id: string | null
          template_name: string | null
        }
        ComputedFields: never
        Insert: {
          body: string
          body_sha256: string
          channel: string
          claim_code?: string | null
          claim_id?: string | null
          created_at?: string
          created_by: string
          hospital_id: string
          id?: string
          organization_id: string
          recipient: string
          subject?: string
          template_id?: string | null
          template_name?: string | null
        }
        Update: {
          body?: string
          body_sha256?: string
          channel?: string
          claim_code?: string | null
          claim_id?: string | null
          created_at?: string
          created_by?: string
          hospital_id?: string
          id?: string
          organization_id?: string
          recipient?: string
          subject?: string
          template_id?: string | null
          template_name?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "outbound_messages_hospital_id_fkey"
            columns: ["hospital_id"]
            isOneToOne: false
            referencedRelation: "hospitals"
            referencedColumns: ["id"]
          },
        ]
      }
      patients: {
        Row: {
          created_at: string
          created_by: string | null
          date_of_birth: string | null
          deleted_at: string | null
          full_name: string
          gender: string | null
          hospital_id: string
          id: string
          member_id: string | null
          organization_id: string
          phone: string | null
          uhid: string | null
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string | null
          date_of_birth?: string | null
          deleted_at?: string | null
          full_name: string
          gender?: string | null
          hospital_id: string
          id?: string
          member_id?: string | null
          organization_id: string
          phone?: string | null
          uhid?: string | null
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          created_at?: string
          created_by?: string | null
          date_of_birth?: string | null
          deleted_at?: string | null
          full_name?: string
          gender?: string | null
          hospital_id?: string
          id?: string
          member_id?: string | null
          organization_id?: string
          phone?: string | null
          uhid?: string | null
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "patients_hospital_id_fkey"
            columns: ["hospital_id"]
            isOneToOne: false
            referencedRelation: "hospitals"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "patients_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      payer_commitments: {
        Row: {
          amount: number | null
          created_at: string
          due_date: string | null
          hospital_id: string
          id: string
          meeting_id: string
          status: string
          title: string
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          amount?: number | null
          created_at?: string
          due_date?: string | null
          hospital_id: string
          id?: string
          meeting_id: string
          status?: string
          title: string
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          amount?: number | null
          created_at?: string
          due_date?: string | null
          hospital_id?: string
          id?: string
          meeting_id?: string
          status?: string
          title?: string
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "payer_commitments_hospital_id_fkey"
            columns: ["hospital_id"]
            isOneToOne: false
            referencedRelation: "hospitals"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "payer_commitments_meeting_id_fkey"
            columns: ["meeting_id"]
            isOneToOne: false
            referencedRelation: "payer_meetings"
            referencedColumns: ["id"]
          },
        ]
      }
      payer_contracts: {
        Row: {
          cashless_tier: string | null
          created_at: string
          expiry_date: string
          hospital_id: string
          id: string
          insurer_id: string | null
          notes: string | null
          notice_days: number
          reference_no: string | null
          settlement_days: number | null
          start_date: string | null
          status: string
          tariff_review_date: string | null
          tpa_id: string | null
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          cashless_tier?: string | null
          created_at?: string
          expiry_date: string
          hospital_id: string
          id?: string
          insurer_id?: string | null
          notes?: string | null
          notice_days?: number
          reference_no?: string | null
          settlement_days?: number | null
          start_date?: string | null
          status?: string
          tariff_review_date?: string | null
          tpa_id?: string | null
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          cashless_tier?: string | null
          created_at?: string
          expiry_date?: string
          hospital_id?: string
          id?: string
          insurer_id?: string | null
          notes?: string | null
          notice_days?: number
          reference_no?: string | null
          settlement_days?: number | null
          start_date?: string | null
          status?: string
          tariff_review_date?: string | null
          tpa_id?: string | null
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "payer_contracts_hospital_id_fkey"
            columns: ["hospital_id"]
            isOneToOne: false
            referencedRelation: "hospitals"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "payer_contracts_insurer_id_fkey"
            columns: ["insurer_id"]
            isOneToOne: false
            referencedRelation: "insurers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "payer_contracts_tpa_id_fkey"
            columns: ["tpa_id"]
            isOneToOne: false
            referencedRelation: "tpas"
            referencedColumns: ["id"]
          },
        ]
      }
      payer_meetings: {
        Row: {
          created_at: string
          created_by: string | null
          hospital_attendees: string | null
          hospital_id: string
          id: string
          insurer_id: string | null
          meeting_date: string
          meeting_type: string
          payer_attendees: string | null
          summary: string
          tpa_id: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string | null
          hospital_attendees?: string | null
          hospital_id: string
          id?: string
          insurer_id?: string | null
          meeting_date: string
          meeting_type?: string
          payer_attendees?: string | null
          summary: string
          tpa_id?: string | null
        }
        Update: {
          created_at?: string
          created_by?: string | null
          hospital_attendees?: string | null
          hospital_id?: string
          id?: string
          insurer_id?: string | null
          meeting_date?: string
          meeting_type?: string
          payer_attendees?: string | null
          summary?: string
          tpa_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "payer_meetings_hospital_id_fkey"
            columns: ["hospital_id"]
            isOneToOne: false
            referencedRelation: "hospitals"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "payer_meetings_insurer_id_fkey"
            columns: ["insurer_id"]
            isOneToOne: false
            referencedRelation: "insurers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "payer_meetings_tpa_id_fkey"
            columns: ["tpa_id"]
            isOneToOne: false
            referencedRelation: "tpas"
            referencedColumns: ["id"]
          },
        ]
      }
      payer_user_assignments: {
        Row: {
          allowed_hospital_ids: string[] | null
          created_at: string
          created_by: string | null
          id: string
          insurer_id: string | null
          payer_role: string
          status: string
          tpa_id: string | null
          updated_at: string
          updated_by: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          allowed_hospital_ids?: string[] | null
          created_at?: string
          created_by?: string | null
          id?: string
          insurer_id?: string | null
          payer_role?: string
          status?: string
          tpa_id?: string | null
          updated_at?: string
          updated_by?: string | null
          user_id: string
        }
        Update: {
          allowed_hospital_ids?: string[] | null
          created_at?: string
          created_by?: string | null
          id?: string
          insurer_id?: string | null
          payer_role?: string
          status?: string
          tpa_id?: string | null
          updated_at?: string
          updated_by?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "payer_user_assignments_insurer_id_fkey"
            columns: ["insurer_id"]
            isOneToOne: false
            referencedRelation: "insurers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "payer_user_assignments_tpa_id_fkey"
            columns: ["tpa_id"]
            isOneToOne: false
            referencedRelation: "tpas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "payer_user_assignments_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: true
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      permissions: {
        Row: {
          action: string
          created_at: string
          id: string
          module: string
        }
        ComputedFields: never
        Insert: {
          action: string
          created_at?: string
          id?: string
          module: string
        }
        Update: {
          action?: string
          created_at?: string
          id?: string
          module?: string
        }
        Relationships: []
      }
      platform_broadcasts: {
        Row: {
          body: string
          created_at: string
          created_by: string
          id: string
          kind: string
          published_at: string | null
          severity: string
          status: string
          target_activity: string
          target_group_id: string | null
          target_role: string | null
          target_state: string | null
          title: string
        }
        ComputedFields: never
        Insert: {
          body: string
          created_at?: string
          created_by: string
          id?: string
          kind?: string
          published_at?: string | null
          severity?: string
          status?: string
          target_activity?: string
          target_group_id?: string | null
          target_role?: string | null
          target_state?: string | null
          title: string
        }
        Update: {
          body?: string
          created_at?: string
          created_by?: string
          id?: string
          kind?: string
          published_at?: string | null
          severity?: string
          status?: string
          target_activity?: string
          target_group_id?: string | null
          target_role?: string | null
          target_state?: string | null
          title?: string
        }
        Relationships: [
          {
            foreignKeyName: "platform_broadcasts_target_group_id_fkey"
            columns: ["target_group_id"]
            isOneToOne: false
            referencedRelation: "hospital_groups"
            referencedColumns: ["id"]
          },
        ]
      }
      preauths: {
        Row: {
          admission_id: string
          approved_amount: number | null
          created_at: string
          created_by: string | null
          decided_at: string | null
          hospital_id: string
          id: string
          kind: string
          organization_id: string
          reference_no: string | null
          remarks: string | null
          requested_amount: number
          requested_at: string
          status: string
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          admission_id: string
          approved_amount?: number | null
          created_at?: string
          created_by?: string | null
          decided_at?: string | null
          hospital_id: string
          id?: string
          kind?: string
          organization_id: string
          reference_no?: string | null
          remarks?: string | null
          requested_amount?: number
          requested_at?: string
          status?: string
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          admission_id?: string
          approved_amount?: number | null
          created_at?: string
          created_by?: string | null
          decided_at?: string | null
          hospital_id?: string
          id?: string
          kind?: string
          organization_id?: string
          reference_no?: string | null
          remarks?: string | null
          requested_amount?: number
          requested_at?: string
          status?: string
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "preauths_admission_id_fkey"
            columns: ["admission_id"]
            isOneToOne: false
            referencedRelation: "admissions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "preauths_hospital_id_fkey"
            columns: ["hospital_id"]
            isOneToOne: false
            referencedRelation: "hospitals"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "preauths_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      profiles: {
        Row: {
          availability: string
          backup_user_id: string | null
          created_at: string
          created_by: string | null
          department_id: string | null
          email: string | null
          employee_code: string | null
          full_name: string
          id: string
          is_platform_user: boolean
          job_title: string | null
          last_active_at: string | null
          onboarded_at: string | null
          organization_id: string | null
          phone: string | null
          status: string
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          availability?: string
          backup_user_id?: string | null
          created_at?: string
          created_by?: string | null
          department_id?: string | null
          email?: string | null
          employee_code?: string | null
          full_name?: string
          id: string
          is_platform_user?: boolean
          job_title?: string | null
          last_active_at?: string | null
          onboarded_at?: string | null
          organization_id?: string | null
          phone?: string | null
          status?: string
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          availability?: string
          backup_user_id?: string | null
          created_at?: string
          created_by?: string | null
          department_id?: string | null
          email?: string | null
          employee_code?: string | null
          full_name?: string
          id?: string
          is_platform_user?: boolean
          job_title?: string | null
          last_active_at?: string | null
          onboarded_at?: string | null
          organization_id?: string | null
          phone?: string | null
          status?: string
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "profiles_department_id_fkey"
            columns: ["department_id"]
            isOneToOne: false
            referencedRelation: "departments"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "profiles_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      reminder_rules: {
        Row: {
          created_at: string
          created_by: string | null
          escalation_level: number
          hospital_id: string | null
          id: string
          insurer_id: string | null
          is_active: boolean
          name: string
          notify_roles: string[]
          organization_id: string | null
          rule_key: string
          threshold_hours: number
          tpa_id: string | null
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string | null
          escalation_level?: number
          hospital_id?: string | null
          id?: string
          insurer_id?: string | null
          is_active?: boolean
          name: string
          notify_roles?: string[]
          organization_id?: string | null
          rule_key: string
          threshold_hours: number
          tpa_id?: string | null
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          created_at?: string
          created_by?: string | null
          escalation_level?: number
          hospital_id?: string | null
          id?: string
          insurer_id?: string | null
          is_active?: boolean
          name?: string
          notify_roles?: string[]
          organization_id?: string | null
          rule_key?: string
          threshold_hours?: number
          tpa_id?: string | null
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "reminder_rules_hospital_id_fkey"
            columns: ["hospital_id"]
            isOneToOne: false
            referencedRelation: "hospitals"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "reminder_rules_insurer_id_fkey"
            columns: ["insurer_id"]
            isOneToOne: false
            referencedRelation: "insurers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "reminder_rules_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "reminder_rules_tpa_id_fkey"
            columns: ["tpa_id"]
            isOneToOne: false
            referencedRelation: "tpas"
            referencedColumns: ["id"]
          },
        ]
      }
      role_permissions: {
        Row: {
          created_at: string
          id: string
          permission_id: string
          role_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          permission_id: string
          role_id: string
        }
        Update: {
          created_at?: string
          id?: string
          permission_id?: string
          role_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "role_permissions_permission_id_fkey"
            columns: ["permission_id"]
            isOneToOne: false
            referencedRelation: "permissions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "role_permissions_role_id_fkey"
            columns: ["role_id"]
            isOneToOne: false
            referencedRelation: "roles"
            referencedColumns: ["id"]
          },
        ]
      }
      roles: {
        Row: {
          created_at: string
          created_by: string | null
          description: string | null
          id: string
          is_system: boolean
          key: string
          name: string
          organization_id: string | null
          role_level: string
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string | null
          description?: string | null
          id?: string
          is_system?: boolean
          key: string
          name: string
          organization_id?: string | null
          role_level?: string
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          created_at?: string
          created_by?: string | null
          description?: string | null
          id?: string
          is_system?: boolean
          key?: string
          name?: string
          organization_id?: string | null
          role_level?: string
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "roles_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      settings: {
        Row: {
          created_at: string
          hospital_id: string | null
          id: string
          key: string
          organization_id: string | null
          updated_at: string
          updated_by: string | null
          value: NonNullable<Json>
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          hospital_id?: string | null
          id?: string
          key: string
          organization_id?: string | null
          updated_at?: string
          updated_by?: string | null
          value?: NonNullable<Json>
        }
        Update: {
          created_at?: string
          hospital_id?: string | null
          id?: string
          key?: string
          organization_id?: string | null
          updated_at?: string
          updated_by?: string | null
          value?: NonNullable<Json>
        }
        Relationships: [
          {
            foreignKeyName: "settings_hospital_id_fkey"
            columns: ["hospital_id"]
            isOneToOne: false
            referencedRelation: "hospitals"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "settings_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      short_payment_rules: {
        Row: {
          created_at: string
          exclude_copay: boolean | null
          hospital_id: string
          id: string
          insurer_id: string | null
          min_amount: number
          reply_days: number | null
          tpa_id: string | null
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          exclude_copay?: boolean | null
          hospital_id: string
          id?: string
          insurer_id?: string | null
          min_amount: number
          reply_days?: number | null
          tpa_id?: string | null
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          created_at?: string
          exclude_copay?: boolean | null
          hospital_id?: string
          id?: string
          insurer_id?: string | null
          min_amount?: number
          reply_days?: number | null
          tpa_id?: string | null
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "short_payment_rules_hospital_id_fkey"
            columns: ["hospital_id"]
            isOneToOne: false
            referencedRelation: "hospitals"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "short_payment_rules_insurer_id_fkey"
            columns: ["insurer_id"]
            isOneToOne: false
            referencedRelation: "insurers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "short_payment_rules_tpa_id_fkey"
            columns: ["tpa_id"]
            isOneToOne: false
            referencedRelation: "tpas"
            referencedColumns: ["id"]
          },
        ]
      }
      sla_rules: {
        Row: {
          created_at: string
          created_by: string | null
          description: string | null
          hospital_id: string | null
          id: string
          insurer_id: string | null
          is_active: boolean
          organization_id: string | null
          process: string
          target_hours: number
          tpa_id: string | null
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string | null
          description?: string | null
          hospital_id?: string | null
          id?: string
          insurer_id?: string | null
          is_active?: boolean
          organization_id?: string | null
          process: string
          target_hours: number
          tpa_id?: string | null
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          created_at?: string
          created_by?: string | null
          description?: string | null
          hospital_id?: string | null
          id?: string
          insurer_id?: string | null
          is_active?: boolean
          organization_id?: string | null
          process?: string
          target_hours?: number
          tpa_id?: string | null
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "sla_rules_hospital_id_fkey"
            columns: ["hospital_id"]
            isOneToOne: false
            referencedRelation: "hospitals"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "sla_rules_insurer_id_fkey"
            columns: ["insurer_id"]
            isOneToOne: false
            referencedRelation: "insurers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "sla_rules_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "sla_rules_tpa_id_fkey"
            columns: ["tpa_id"]
            isOneToOne: false
            referencedRelation: "tpas"
            referencedColumns: ["id"]
          },
        ]
      }
      tasks: {
        Row: {
          amount_at_stake: number
          assigned_to: string | null
          branch_id: string | null
          claim_id: string | null
          completed_at: string | null
          created_at: string
          created_by: string | null
          description: string | null
          due_at: string | null
          entity_id: string | null
          entity_type: string
          escalation_level: number
          hospital_id: string
          id: string
          last_reminded_at: string | null
          organization_id: string
          priority: string
          query_cycle: number | null
          rule_id: string | null
          spoc_id: string | null
          status: string
          task_type: string
          team_id: string | null
          title: string
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          amount_at_stake?: number
          assigned_to?: string | null
          branch_id?: string | null
          claim_id?: string | null
          completed_at?: string | null
          created_at?: string
          created_by?: string | null
          description?: string | null
          due_at?: string | null
          entity_id?: string | null
          entity_type?: string
          escalation_level?: number
          hospital_id: string
          id?: string
          last_reminded_at?: string | null
          organization_id: string
          priority?: string
          query_cycle?: number | null
          rule_id?: string | null
          spoc_id?: string | null
          status?: string
          task_type?: string
          team_id?: string | null
          title: string
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          amount_at_stake?: number
          assigned_to?: string | null
          branch_id?: string | null
          claim_id?: string | null
          completed_at?: string | null
          created_at?: string
          created_by?: string | null
          description?: string | null
          due_at?: string | null
          entity_id?: string | null
          entity_type?: string
          escalation_level?: number
          hospital_id?: string
          id?: string
          last_reminded_at?: string | null
          organization_id?: string
          priority?: string
          query_cycle?: number | null
          rule_id?: string | null
          spoc_id?: string | null
          status?: string
          task_type?: string
          team_id?: string | null
          title?: string
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "tasks_assigned_to_fkey"
            columns: ["assigned_to"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tasks_branch_id_fkey"
            columns: ["branch_id"]
            isOneToOne: false
            referencedRelation: "branches"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tasks_claim_id_fkey"
            columns: ["claim_id"]
            isOneToOne: false
            referencedRelation: "claims"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tasks_hospital_id_fkey"
            columns: ["hospital_id"]
            isOneToOne: false
            referencedRelation: "hospitals"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tasks_spoc_id_fkey"
            columns: ["spoc_id"]
            isOneToOne: false
            referencedRelation: "tpa_spocs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tasks_team_id_fkey"
            columns: ["team_id"]
            isOneToOne: false
            referencedRelation: "teams"
            referencedColumns: ["id"]
          },
        ]
      }
      team_members: {
        Row: {
          created_at: string
          created_by: string | null
          id: string
          organization_id: string
          role_in_team: string
          team_id: string
          updated_at: string
          updated_by: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string | null
          id?: string
          organization_id: string
          role_in_team?: string
          team_id: string
          updated_at?: string
          updated_by?: string | null
          user_id: string
        }
        Update: {
          created_at?: string
          created_by?: string | null
          id?: string
          organization_id?: string
          role_in_team?: string
          team_id?: string
          updated_at?: string
          updated_by?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "team_members_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "team_members_team_id_fkey"
            columns: ["team_id"]
            isOneToOne: false
            referencedRelation: "teams"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "team_members_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      team_targets: {
        Row: {
          appeals_target: number
          cash_target: number
          created_at: string
          followups_target: number
          hospital_id: string
          id: string
          month: string
          recovered_target: number
          settled_target: number
          updated_at: string
          updated_by: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          appeals_target?: number
          cash_target?: number
          created_at?: string
          followups_target?: number
          hospital_id: string
          id?: string
          month: string
          recovered_target?: number
          settled_target?: number
          updated_at?: string
          updated_by?: string | null
          user_id: string
        }
        Update: {
          appeals_target?: number
          cash_target?: number
          created_at?: string
          followups_target?: number
          hospital_id?: string
          id?: string
          month?: string
          recovered_target?: number
          settled_target?: number
          updated_at?: string
          updated_by?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "team_targets_hospital_id_fkey"
            columns: ["hospital_id"]
            isOneToOne: false
            referencedRelation: "hospitals"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "team_targets_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      teams: {
        Row: {
          branch_id: string | null
          code: string
          created_at: string
          created_by: string | null
          deleted_at: string | null
          department_id: string | null
          hospital_id: string
          id: string
          manager_id: string | null
          name: string
          organization_id: string
          status: string
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          branch_id?: string | null
          code: string
          created_at?: string
          created_by?: string | null
          deleted_at?: string | null
          department_id?: string | null
          hospital_id: string
          id?: string
          manager_id?: string | null
          name: string
          organization_id: string
          status?: string
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          branch_id?: string | null
          code?: string
          created_at?: string
          created_by?: string | null
          deleted_at?: string | null
          department_id?: string | null
          hospital_id?: string
          id?: string
          manager_id?: string | null
          name?: string
          organization_id?: string
          status?: string
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "teams_branch_id_fkey"
            columns: ["branch_id"]
            isOneToOne: false
            referencedRelation: "branches"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "teams_department_id_fkey"
            columns: ["department_id"]
            isOneToOne: false
            referencedRelation: "departments"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "teams_hospital_id_fkey"
            columns: ["hospital_id"]
            isOneToOne: false
            referencedRelation: "hospitals"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "teams_manager_id_fkey"
            columns: ["manager_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "teams_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      tpa_reminder_runs: {
        Row: {
          claim_count: number
          created_at: string
          created_by: string | null
          csv_sha256: string
          error: string | null
          hospital_id: string
          id: string
          payer_key: string
          payer_name: string
          recipient: string
          run_date: string
          status: string
          total_pending: number
          trigger: string
        }
        ComputedFields: never
        Insert: {
          claim_count: number
          created_at?: string
          created_by?: string | null
          csv_sha256: string
          error?: string | null
          hospital_id: string
          id?: string
          payer_key: string
          payer_name: string
          recipient: string
          run_date: string
          status: string
          total_pending?: number
          trigger: string
        }
        Update: {
          claim_count?: number
          created_at?: string
          created_by?: string | null
          csv_sha256?: string
          error?: string | null
          hospital_id?: string
          id?: string
          payer_key?: string
          payer_name?: string
          recipient?: string
          run_date?: string
          status?: string
          total_pending?: number
          trigger?: string
        }
        Relationships: [
          {
            foreignKeyName: "tpa_reminder_runs_hospital_id_fkey"
            columns: ["hospital_id"]
            isOneToOne: false
            referencedRelation: "hospitals"
            referencedColumns: ["id"]
          },
        ]
      }
      tpa_reminder_settings: {
        Row: {
          auto_send: boolean
          cc_email: string | null
          hospital_id: string
          min_days_pending: number
          send_days: number[]
          template_id: string | null
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          auto_send?: boolean
          cc_email?: string | null
          hospital_id: string
          min_days_pending?: number
          send_days?: number[]
          template_id?: string | null
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          auto_send?: boolean
          cc_email?: string | null
          hospital_id?: string
          min_days_pending?: number
          send_days?: number[]
          template_id?: string | null
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "tpa_reminder_settings_hospital_id_fkey"
            columns: ["hospital_id"]
            isOneToOne: true
            referencedRelation: "hospitals"
            referencedColumns: ["id"]
          },
        ]
      }
      tpa_spocs: {
        Row: {
          branch_id: string | null
          created_at: string
          created_by: string | null
          designation: string | null
          email: string | null
          escalation_level: number
          hospital_id: string | null
          id: string
          insurer_id: string | null
          location: string | null
          name: string
          organization_id: string
          phone: string | null
          status: string
          tpa_id: string | null
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          branch_id?: string | null
          created_at?: string
          created_by?: string | null
          designation?: string | null
          email?: string | null
          escalation_level?: number
          hospital_id?: string | null
          id?: string
          insurer_id?: string | null
          location?: string | null
          name: string
          organization_id: string
          phone?: string | null
          status?: string
          tpa_id?: string | null
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          branch_id?: string | null
          created_at?: string
          created_by?: string | null
          designation?: string | null
          email?: string | null
          escalation_level?: number
          hospital_id?: string | null
          id?: string
          insurer_id?: string | null
          location?: string | null
          name?: string
          organization_id?: string
          phone?: string | null
          status?: string
          tpa_id?: string | null
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "tpa_spocs_branch_id_fkey"
            columns: ["branch_id"]
            isOneToOne: false
            referencedRelation: "branches"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tpa_spocs_hospital_id_fkey"
            columns: ["hospital_id"]
            isOneToOne: false
            referencedRelation: "hospitals"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tpa_spocs_insurer_id_fkey"
            columns: ["insurer_id"]
            isOneToOne: false
            referencedRelation: "insurers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tpa_spocs_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tpa_spocs_tpa_id_fkey"
            columns: ["tpa_id"]
            isOneToOne: false
            referencedRelation: "tpas"
            referencedColumns: ["id"]
          },
        ]
      }
      tpas: {
        Row: {
          aliases: string[]
          created_at: string
          created_by: string | null
          deleted_at: string | null
          escalation_email: string | null
          id: string
          name: string
          organization_id: string
          portal_url: string | null
          preferred_channel: string
          relationship_notes: string | null
          status: string
          support_email: string | null
          support_phone: string | null
          target_payment_days: number | null
          tpa_code: string
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          aliases?: string[]
          created_at?: string
          created_by?: string | null
          deleted_at?: string | null
          escalation_email?: string | null
          id?: string
          name: string
          organization_id: string
          portal_url?: string | null
          preferred_channel?: string
          relationship_notes?: string | null
          status?: string
          support_email?: string | null
          support_phone?: string | null
          target_payment_days?: number | null
          tpa_code: string
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          aliases?: string[]
          created_at?: string
          created_by?: string | null
          deleted_at?: string | null
          escalation_email?: string | null
          id?: string
          name?: string
          organization_id?: string
          portal_url?: string | null
          preferred_channel?: string
          relationship_notes?: string | null
          status?: string
          support_email?: string | null
          support_phone?: string | null
          target_payment_days?: number | null
          tpa_code?: string
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "tpas_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      user_roles: {
        Row: {
          branch_id: string | null
          created_at: string
          created_by: string | null
          hospital_id: string | null
          id: string
          organization_id: string | null
          role_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          branch_id?: string | null
          created_at?: string
          created_by?: string | null
          hospital_id?: string | null
          id?: string
          organization_id?: string | null
          role_id: string
          user_id: string
        }
        Update: {
          branch_id?: string | null
          created_at?: string
          created_by?: string | null
          hospital_id?: string | null
          id?: string
          organization_id?: string | null
          role_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "user_roles_branch_id_fkey"
            columns: ["branch_id"]
            isOneToOne: false
            referencedRelation: "branches"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "user_roles_hospital_id_fkey"
            columns: ["hospital_id"]
            isOneToOne: false
            referencedRelation: "hospitals"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "user_roles_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "user_roles_role_id_fkey"
            columns: ["role_id"]
            isOneToOne: false
            referencedRelation: "roles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "user_roles_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      user_scopes: {
        Row: {
          branch_id: string | null
          created_at: string
          created_by: string | null
          hospital_group_id: string | null
          hospital_id: string | null
          id: string
          organization_id: string | null
          scope_type: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          branch_id?: string | null
          created_at?: string
          created_by?: string | null
          hospital_group_id?: string | null
          hospital_id?: string | null
          id?: string
          organization_id?: string | null
          scope_type: string
          user_id: string
        }
        Update: {
          branch_id?: string | null
          created_at?: string
          created_by?: string | null
          hospital_group_id?: string | null
          hospital_id?: string | null
          id?: string
          organization_id?: string | null
          scope_type?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "user_scopes_branch_id_fkey"
            columns: ["branch_id"]
            isOneToOne: false
            referencedRelation: "branches"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "user_scopes_hospital_group_id_fkey"
            columns: ["hospital_group_id"]
            isOneToOne: false
            referencedRelation: "hospital_groups"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "user_scopes_hospital_id_fkey"
            columns: ["hospital_id"]
            isOneToOne: false
            referencedRelation: "hospitals"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "user_scopes_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "user_scopes_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      apply_email_event: {
        Args: { _changes: Json; _event: string; _note?: string }
        Returns: Json
      }
      apply_hospital_setup: {
        Args: { _data: Json; _hospital: string }
        Returns: Json
      }
      bootstrap_user: {
        Args: { _email: string; _full_name?: string; _user_id: string }
        Returns: string
      }
      can_access_branch: {
        Args: { _branch_id: string; _user_id: string }
        Returns: boolean
      }
      can_access_hospital: {
        Args: { _hospital_id: string; _user_id: string }
        Returns: boolean
      }
      can_access_org: {
        Args: { _organization_id: string; _user_id: string }
        Returns: boolean
      }
      claim_outstanding:
        | {
            Args: { _approved: number; _settled: number; _tds: number }
            Returns: number
          }
        | {
            Args: {
              _adjusted: number
              _approved: number
              _settled: number
              _tds: number
            }
            Returns: number
          }
      email_exact_claim_candidates: {
        Args: { _hospital: string; _numbers: string[] }
        Returns: {
          claim_id: string
          identifier_type: string
          identifier_value: string
        }[]
      }
      email_queue_access: {
        Args: { _action: string; _hospital: string }
        Returns: boolean
      }
      has_permission: {
        Args: { _action: string; _module: string; _user_id: string }
        Returns: boolean
      }
      is_hospital_admin: {
        Args: { _hospital_id: string; _user_id: string }
        Returns: boolean
      }
      is_overridable_role: { Args: { _role_id: string }; Returns: boolean }
      is_payer_user: { Args: { _user_id: string }; Returns: boolean }
      is_super_admin: { Args: { _user_id: string }; Returns: boolean }
      my_payer_context: { Args: Record<PropertyKey, never>; Returns: Json }
      my_permissions: { Args: Record<PropertyKey, never>; Returns: string[] }
      payer_can_access_claim: {
        Args: {
          _hospital_id: string
          _insurer_id: string
          _tpa_id: string
          _user_id: string
        }
        Returns: boolean
      }
      payer_claims: {
        Args: { _page?: number; _search?: string }
        Returns: Json
      }
      payer_claims_for: {
        Args: { _page: number; _search: string; _user_id: string }
        Returns: Json
      }
      pick_reminder_rule: {
        Args: {
          _hosp: string
          _ins: string
          _key: string
          _org: string
          _tpa: string
        }
        Returns: {
          created_at: string
          created_by: string | null
          escalation_level: number
          hospital_id: string | null
          id: string
          insurer_id: string | null
          is_active: boolean
          name: string
          notify_roles: string[]
          organization_id: string | null
          rule_key: string
          threshold_hours: number
          tpa_id: string | null
          updated_at: string
          updated_by: string | null
        }
        SetofOptions: {
          from: "*"
          to: "reminder_rules"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      pick_spoc: {
        Args: { _hosp: string; _ins: string; _level: number; _tpa: string }
        Returns: string
      }
      platform_broadcast_history: { Args: { _page?: number }; Returns: Json }
      platform_fleet: {
        Args: {
          _activity?: string
          _page?: number
          _search?: string
          _state?: string
          _status?: string
        }
        Returns: Json
      }
      platform_pulse: { Args: Record<PropertyKey, never>; Returns: Json }
      publish_platform_broadcast: {
        Args: { _confirm?: boolean; _id: string }
        Returns: Json
      }
      query_cycle_from_text: { Args: { _text: string }; Returns: number }
      reconcile_receipt: {
        Args: { _claim: string; _receipt: string; _tds: number }
        Returns: Json
      }
      record_field_submission: {
        Args: {
          _acknowledgement_ref: string
          _channel: string
          _claim_id: string
          _courier_name: string
          _external_claim_no: string
          _notes: string
          _original_file_name: string
          _proof_path: string
          _received_by: string
          _submitted_at: string
        }
        Returns: Json
      }
      resolve_claim_variance: {
        Args: {
          _amount: number
          _category: string
          _claim: string
          _reason: string
        }
        Returns: Json
      }
      role_recipients: {
        Args: { _hosp: string; _roles: string[] }
        Returns: string[]
      }
      run_rcm_engine: { Args: Record<PropertyKey, never>; Returns: Json }
      save_denial_outcome: {
        Args: {
          _appeal: string
          _category: string
          _id: string
          _note: string
          _reason: string
          _recovered: number
          _status: string
        }
        Returns: Json
      }
      scheme_required_documents: {
        Args: { _scenario: string; _scheme: string }
        Returns: string[]
      }
      sla_hours: {
        Args: {
          _default: number
          _hosp: string
          _ins: string
          _process: string
          _tpa: string
        }
        Returns: number
      }
      split_receipt: { Args: { _lines: Json; _receipt: string }; Returns: Json }
      team_achievement: {
        Args: { _by?: string; _from: string; _hospital: string; _to: string }
        Returns: {
          appeals: number
          cash: number
          followups: number
          recovered: number
          settled: number
          user_id: string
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
  public: {
    Enums: {},
  },
} as const
