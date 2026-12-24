export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[];

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "14.18";
  };
  public: {
    Tables: {
      banned_words: {
        Row: {
          created_at: string;
          created_by: string | null;
          id: string;
          word: string;
        };
        Insert: {
          created_at?: string;
          created_by?: string | null;
          id?: string;
          word: string;
        };
        Update: {
          created_at?: string;
          created_by?: string | null;
          id?: string;
          word?: string;
        };
        Relationships: [
          {
            foreignKeyName: "banned_words_created_by_fkey";
            columns: ["created_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      categories: {
        Row: {
          created_at: string;
          description: string;
          id: string;
          kind: string;
          name: string;
          position: number;
          slug: string;
        };
        Insert: {
          created_at?: string;
          description?: string;
          id?: string;
          kind: string;
          name: string;
          position?: number;
          slug: string;
        };
        Update: {
          created_at?: string;
          description?: string;
          id?: string;
          kind?: string;
          name?: string;
          position?: number;
          slug?: string;
        };
        Relationships: [];
      };
      comments: {
        Row: {
          author_id: string;
          content: string;
          created_at: string;
          id: string;
          post_id: string;
          status: string;
          updated_at: string;
        };
        Insert: {
          author_id: string;
          content: string;
          created_at?: string;
          id?: string;
          post_id: string;
          status?: string;
          updated_at?: string;
        };
        Update: {
          author_id?: string;
          content?: string;
          created_at?: string;
          id?: string;
          post_id?: string;
          status?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "comments_author_id_fkey";
            columns: ["author_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "comments_post_id_fkey";
            columns: ["post_id"];
            isOneToOne: false;
            referencedRelation: "posts";
            referencedColumns: ["id"];
          },
        ];
      };
      posts: {
        Row: {
          /** Computed field (0012_votes_likes.sql), read-only. */
          like_count: number;
          author_id: string | null;
          category_id: string | null;
          content: string;
          cover_image_url: string | null;
          created_at: string;
          excerpt: string;
          id: string;
          published_at: string | null;
          slug: string;
          status: string;
          title: string;
          updated_at: string;
        };
        Insert: {
          author_id?: string | null;
          category_id?: string | null;
          content: string;
          cover_image_url?: string | null;
          created_at?: string;
          excerpt?: string;
          id?: string;
          published_at?: string | null;
          slug: string;
          status?: string;
          title: string;
          updated_at?: string;
        };
        Update: {
          author_id?: string | null;
          category_id?: string | null;
          content?: string;
          cover_image_url?: string | null;
          created_at?: string;
          excerpt?: string;
          id?: string;
          published_at?: string | null;
          slug?: string;
          status?: string;
          title?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "posts_author_id_fkey";
            columns: ["author_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "posts_category_id_fkey";
            columns: ["category_id"];
            isOneToOne: false;
            referencedRelation: "categories";
            referencedColumns: ["id"];
          },
        ];
      };
      profiles: {
        Row: {
          avatar_url: string | null;
          bio: string;
          custom_css: string;
          search_tags: string[];
          schedule_accent: string;
          schedule_tone: string;
          legend: boolean;
          featured: boolean;
          show_legend: boolean | null;
          created_at: string;
          display_name: string;
          id: string;
          is_live: boolean;
          role: Database["public"]["Enums"]["app_role"];
          shown_tag_id: string | null;
          worn_frame_id: string | null;
          shown_title_id: string | null;
          timezone: string | null;
          stream_url: string | null;
          updated_at: string;
          username: string;
        };
        Insert: {
          avatar_url?: string | null;
          bio?: string;
          custom_css?: string;
          search_tags?: string[];
          schedule_accent?: string;
          schedule_tone?: string;
          show_legend?: boolean | null;
          created_at?: string;
          display_name: string;
          id: string;
          is_live?: boolean;
          role?: Database["public"]["Enums"]["app_role"];
          shown_tag_id?: string | null;
          worn_frame_id?: string | null;
          shown_title_id?: string | null;
          timezone?: string | null;
          stream_url?: string | null;
          updated_at?: string;
          username: string;
        };
        Update: {
          avatar_url?: string | null;
          bio?: string;
          custom_css?: string;
          search_tags?: string[];
          schedule_accent?: string;
          schedule_tone?: string;
          show_legend?: boolean | null;
          created_at?: string;
          display_name?: string;
          id?: string;
          is_live?: boolean;
          role?: Database["public"]["Enums"]["app_role"];
          shown_tag_id?: string | null;
          worn_frame_id?: string | null;
          shown_title_id?: string | null;
          timezone?: string | null;
          stream_url?: string | null;
          updated_at?: string;
          username?: string;
        };
        Relationships: [
          {
            foreignKeyName: "profiles_shown_tag_id_fkey";
            columns: ["shown_tag_id"];
            isOneToOne: false;
            referencedRelation: "streamer_tags";
            referencedColumns: ["profile_id"];
          },
          {
            foreignKeyName: "profiles_shown_title_id_fkey";
            columns: ["shown_title_id"];
            isOneToOne: false;
            referencedRelation: "titles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "profiles_worn_frame_id_fkey";
            columns: ["worn_frame_id"];
            isOneToOne: false;
            referencedRelation: "frame_grants";
            referencedColumns: ["id"];
          },
        ];
      };
      replies: {
        Row: {
          /** Computed field (0012_votes_likes.sql), read-only. */
          reply_score: number;
          author_id: string;
          content: string;
          created_at: string;
          id: string;
          status: string;
          thread_id: string;
          updated_at: string;
        };
        Insert: {
          author_id: string;
          content: string;
          created_at?: string;
          id?: string;
          status?: string;
          thread_id: string;
          updated_at?: string;
        };
        Update: {
          author_id?: string;
          content?: string;
          created_at?: string;
          id?: string;
          status?: string;
          thread_id?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "replies_author_id_fkey";
            columns: ["author_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "replies_thread_id_fkey";
            columns: ["thread_id"];
            isOneToOne: false;
            referencedRelation: "threads";
            referencedColumns: ["id"];
          },
        ];
      };
      reports: {
        Row: {
          created_at: string;
          details: string;
          id: string;
          reason: string;
          reporter_id: string;
          resolved_at: string | null;
          resolved_by: string | null;
          status: string;
          target_id: string;
          target_type: string;
        };
        Insert: {
          created_at?: string;
          details?: string;
          id?: string;
          reason: string;
          reporter_id: string;
          resolved_at?: string | null;
          resolved_by?: string | null;
          status?: string;
          target_id: string;
          target_type: string;
        };
        Update: {
          created_at?: string;
          details?: string;
          id?: string;
          reason?: string;
          reporter_id?: string;
          resolved_at?: string | null;
          resolved_by?: string | null;
          status?: string;
          target_id?: string;
          target_type?: string;
        };
        Relationships: [
          {
            foreignKeyName: "reports_reporter_id_fkey";
            columns: ["reporter_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "reports_resolved_by_fkey";
            columns: ["resolved_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      streamer_applications: {
        Row: {
          about: string;
          created_at: string;
          id: string;
          kind: string;
          links: string[];
          reviewed_at: string | null;
          reviewed_by: string | null;
          status: string;
          user_id: string;
        };
        Insert: {
          about: string;
          created_at?: string;
          id?: string;
          kind?: string;
          links: string[];
          reviewed_at?: string | null;
          reviewed_by?: string | null;
          status?: string;
          user_id: string;
        };
        Update: {
          about?: string;
          created_at?: string;
          id?: string;
          kind?: string;
          links?: string[];
          reviewed_at?: string | null;
          reviewed_by?: string | null;
          status?: string;
          user_id?: string;
        };
        Relationships: [];
      };
      admin_notifications: {
        Row: {
          application_id: string | null;
          body: string;
          created_at: string;
          id: string;
          kind: string;
          link: string;
          read_at: string | null;
          title: string;
        };
        Insert: {
          application_id?: string | null;
          body?: string;
          created_at?: string;
          id?: string;
          kind: string;
          link?: string;
          read_at?: string | null;
          title: string;
        };
        Update: {
          application_id?: string | null;
          body?: string;
          created_at?: string;
          id?: string;
          kind?: string;
          link?: string;
          read_at?: string | null;
          title?: string;
        };
        Relationships: [
          {
            foreignKeyName: "admin_notifications_application_id_fkey";
            columns: ["application_id"];
            isOneToOne: false;
            referencedRelation: "streamer_applications";
            referencedColumns: ["id"];
          },
        ];
      };
      conversations: {
        Row: {
          a_read_at: string | null;
          b_read_at: string | null;
          created_at: string;
          id: string;
          last_message_at: string;
          user_a: string;
          user_b: string;
        };
        Insert: {
          a_read_at?: string | null;
          b_read_at?: string | null;
          created_at?: string;
          id?: string;
          last_message_at?: string;
          user_a: string;
          user_b: string;
        };
        Update: {
          a_read_at?: string | null;
          b_read_at?: string | null;
          created_at?: string;
          id?: string;
          last_message_at?: string;
          user_a?: string;
          user_b?: string;
        };
        Relationships: [];
      };
      messages: {
        Row: {
          body: string;
          conversation_id: string;
          created_at: string;
          id: string;
          sender_id: string;
        };
        Insert: {
          body: string;
          conversation_id: string;
          created_at?: string;
          id?: string;
          sender_id: string;
        };
        Update: {
          body?: string;
          conversation_id?: string;
          created_at?: string;
          id?: string;
          sender_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "messages_conversation_id_fkey";
            columns: ["conversation_id"];
            isOneToOne: false;
            referencedRelation: "conversations";
            referencedColumns: ["id"];
          },
        ];
      };
      user_blocks: {
        Row: { blocked_id: string; blocker_id: string; created_at: string };
        Insert: { blocked_id: string; blocker_id: string; created_at?: string };
        Update: { blocked_id?: string; blocker_id?: string; created_at?: string };
        Relationships: [];
      };
      message_reports: {
        Row: {
          context: Json;
          created_at: string;
          details: string;
          id: string;
          message_id: string;
          reason: string;
          reported_user_id: string;
          reporter_id: string;
          resolved_at: string | null;
          resolved_by: string | null;
          status: string;
        };
        Insert: {
          context: Json;
          created_at?: string;
          details?: string;
          id?: string;
          message_id: string;
          reason: string;
          reported_user_id: string;
          reporter_id: string;
          resolved_at?: string | null;
          resolved_by?: string | null;
          status?: string;
        };
        Update: {
          context?: Json;
          created_at?: string;
          details?: string;
          id?: string;
          message_id?: string;
          reason?: string;
          reported_user_id?: string;
          reporter_id?: string;
          resolved_at?: string | null;
          resolved_by?: string | null;
          status?: string;
        };
        Relationships: [];
      };
      stream_slots: {
        Row: {
          created_at: string;
          ends: string;
          id: string;
          profile_id: string;
          starts: string;
          title: string;
          weekday: number;
        };
        Insert: {
          created_at?: string;
          ends: string;
          id?: string;
          profile_id: string;
          starts: string;
          title?: string;
          weekday: number;
        };
        Update: {
          created_at?: string;
          ends?: string;
          id?: string;
          profile_id?: string;
          starts?: string;
          title?: string;
          weekday?: number;
        };
        Relationships: [
          {
            foreignKeyName: "stream_slots_profile_id_fkey";
            columns: ["profile_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      stream_events: {
        Row: {
          created_at: string;
          ends_at: string;
          id: string;
          kind: string;
          profile_id: string;
          slot_id: string | null;
          starts_at: string;
          title: string;
        };
        Insert: {
          created_at?: string;
          ends_at: string;
          id?: string;
          kind?: string;
          profile_id: string;
          slot_id?: string | null;
          starts_at: string;
          title?: string;
        };
        Update: {
          created_at?: string;
          ends_at?: string;
          id?: string;
          kind?: string;
          profile_id?: string;
          slot_id?: string | null;
          starts_at?: string;
          title?: string;
        };
        Relationships: [
          {
            foreignKeyName: "stream_events_profile_id_fkey";
            columns: ["profile_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "stream_events_slot_id_fkey";
            columns: ["slot_id"];
            isOneToOne: false;
            referencedRelation: "stream_slots";
            referencedColumns: ["id"];
          },
        ];
      };
      thread_votes: {
        Row: { created_at: string; thread_id: string; user_id: string; value: number };
        Insert: { created_at?: string; thread_id: string; user_id: string; value: number };
        Update: { created_at?: string; thread_id?: string; user_id?: string; value?: number };
        Relationships: [
          {
            foreignKeyName: "thread_votes_thread_id_fkey";
            columns: ["thread_id"];
            isOneToOne: false;
            referencedRelation: "threads";
            referencedColumns: ["id"];
          },
        ];
      };
      reply_votes: {
        Row: { created_at: string; reply_id: string; user_id: string; value: number };
        Insert: { created_at?: string; reply_id: string; user_id: string; value: number };
        Update: { created_at?: string; reply_id?: string; user_id?: string; value?: number };
        Relationships: [
          {
            foreignKeyName: "reply_votes_reply_id_fkey";
            columns: ["reply_id"];
            isOneToOne: false;
            referencedRelation: "replies";
            referencedColumns: ["id"];
          },
        ];
      };
      avatar_frames: {
        Row: {
          created_at: string;
          flag_path: string | null;
          full_path: string;
          hole: number;
          id: string;
          name: string;
          simple_path: string;
          spark_color: string;
          effect: string;
          for_role: Database["public"]["Enums"]["app_role"] | null;
        };
        Insert: {
          created_at?: string;
          flag_path?: string | null;
          full_path: string;
          hole: number;
          id?: string;
          name: string;
          simple_path: string;
          spark_color?: string;
          effect?: string;
          for_role?: Database["public"]["Enums"]["app_role"] | null;
        };
        Update: {
          created_at?: string;
          flag_path?: string | null;
          full_path?: string;
          hole?: number;
          id?: string;
          name?: string;
          simple_path?: string;
          spark_color?: string;
          effect?: string;
          for_role?: Database["public"]["Enums"]["app_role"] | null;
        };
        Relationships: [];
      };
      frame_owners: {
        Row: { created_at: string; frame_id: string; streamer_id: string };
        Insert: { created_at?: string; frame_id: string; streamer_id: string };
        Update: { created_at?: string; frame_id?: string; streamer_id?: string };
        Relationships: [
          {
            foreignKeyName: "frame_owners_frame_id_fkey";
            columns: ["frame_id"];
            isOneToOne: false;
            referencedRelation: "avatar_frames";
            referencedColumns: ["id"];
          },
        ];
      };
      frame_grants: {
        Row: {
          created_at: string;
          effects: boolean;
          effect_choice: string | null;
          effect_color: string | null;
          legendary: boolean;
          frame_id: string;
          granted_by: string | null;
          id: string;
          kind: string;
          seen_at: string | null;
          user_id: string;
          tier: number | null;
        };
        Insert: {
          created_at?: string;
          effects?: boolean;
          effect_choice?: string | null;
          effect_color?: string | null;
          frame_id: string;
          granted_by?: string | null;
          id?: string;
          kind: string;
          user_id: string;
          tier?: number | null;
        };
        Update: {
          created_at?: string;
          effects?: boolean;
          effect_choice?: string | null;
          effect_color?: string | null;
          frame_id?: string;
          granted_by?: string | null;
          id?: string;
          kind?: string;
          user_id?: string;
          tier?: number | null;
        };
        Relationships: [
          {
            foreignKeyName: "frame_grants_frame_id_fkey";
            columns: ["frame_id"];
            isOneToOne: false;
            referencedRelation: "avatar_frames";
            referencedColumns: ["id"];
          },
        ];
      };
      titles: {
        Row: { id: string; kind: string; name: string; threshold: number };
        Insert: { id: string; kind: string; name: string; threshold: number };
        Update: { id?: string; kind?: string; name?: string; threshold?: number };
        Relationships: [];
      };
      member_titles: {
        Row: { obtained_at: string; seen_at: string | null; title_id: string; user_id: string };
        Insert: {
          obtained_at?: string;
          seen_at?: string | null;
          title_id: string;
          user_id: string;
        };
        Update: {
          obtained_at?: string;
          seen_at?: string | null;
          title_id?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "member_titles_title_id_fkey";
            columns: ["title_id"];
            isOneToOne: false;
            referencedRelation: "titles";
            referencedColumns: ["id"];
          },
        ];
      };
      post_likes: {
        Row: { created_at: string; post_id: string; user_id: string };
        Insert: { created_at?: string; post_id: string; user_id: string };
        Update: { created_at?: string; post_id?: string; user_id?: string };
        Relationships: [
          {
            foreignKeyName: "post_likes_post_id_fkey";
            columns: ["post_id"];
            isOneToOne: false;
            referencedRelation: "posts";
            referencedColumns: ["id"];
          },
        ];
      };
      stream_links: {
        Row: {
          created_at: string;
          id: string;
          platform: string;
          position: number;
          profile_id: string;
          url: string;
        };
        Insert: {
          created_at?: string;
          id?: string;
          platform: string;
          position?: number;
          profile_id: string;
          url: string;
        };
        Update: {
          created_at?: string;
          id?: string;
          platform?: string;
          position?: number;
          profile_id?: string;
          url?: string;
        };
        Relationships: [
          {
            foreignKeyName: "stream_links_profile_id_fkey";
            columns: ["profile_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      threads: {
        Row: {
          /** Computed field (0012_votes_likes.sql), read-only. */
          thread_score: number;
          author_deleted: boolean;
          author_id: string | null;
          body: string;
          category_id: string | null;
          created_at: string;
          id: string;
          is_locked: boolean;
          is_pinned: boolean;
          slug: string;
          status: string;
          title: string;
          updated_at: string;
        };
        Insert: {
          author_deleted?: boolean;
          author_id?: string | null;
          body: string;
          category_id?: string | null;
          created_at?: string;
          id?: string;
          is_locked?: boolean;
          is_pinned?: boolean;
          slug: string;
          status?: string;
          title: string;
          updated_at?: string;
        };
        Update: {
          author_deleted?: boolean;
          author_id?: string | null;
          body?: string;
          category_id?: string | null;
          created_at?: string;
          id?: string;
          is_locked?: boolean;
          is_pinned?: boolean;
          slug?: string;
          status?: string;
          title?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "threads_author_id_fkey";
            columns: ["author_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "threads_category_id_fkey";
            columns: ["category_id"];
            isOneToOne: false;
            referencedRelation: "categories";
            referencedColumns: ["id"];
          },
        ];
      };
      user_roles: {
        Row: {
          created_at: string;
          id: string;
          role: Database["public"]["Enums"]["app_role"];
          user_id: string;
        };
        Insert: {
          created_at?: string;
          id?: string;
          role: Database["public"]["Enums"]["app_role"];
          user_id: string;
        };
        Update: {
          created_at?: string;
          id?: string;
          role?: Database["public"]["Enums"]["app_role"];
          user_id?: string;
        };
        Relationships: [];
      };
      user_sanctions: {
        Row: {
          created_at: string;
          expires_at: string | null;
          id: string;
          kind: string;
          moderator_id: string | null;
          reason: string;
          user_id: string;
        };
        Insert: {
          created_at?: string;
          expires_at?: string | null;
          id?: string;
          kind: string;
          moderator_id?: string | null;
          reason: string;
          user_id: string;
        };
        Update: {
          created_at?: string;
          expires_at?: string | null;
          id?: string;
          kind?: string;
          moderator_id?: string | null;
          reason?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "user_sanctions_moderator_id_fkey";
            columns: ["moderator_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "user_sanctions_user_id_fkey";
            columns: ["user_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      streamer_tags: {
        Row: {
          profile_id: string;
          name: string;
          logo_path: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          profile_id: string;
          name: string;
          logo_path?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          profile_id?: string;
          name?: string;
          logo_path?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "streamer_tags_profile_id_fkey";
            columns: ["profile_id"];
            isOneToOne: true;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      tag_follows: {
        Row: { follower_id: string; tag_id: string; notify: boolean; created_at: string };
        Insert: { follower_id: string; tag_id: string; notify?: boolean; created_at?: string };
        Update: { follower_id?: string; tag_id?: string; notify?: boolean; created_at?: string };
        Relationships: [
          {
            foreignKeyName: "tag_follows_follower_id_fkey";
            columns: ["follower_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      twitch_connections: {
        Row: {
          profile_id: string;
          twitch_user_id: string;
          login: string;
          display_name: string;
          connected_at: string;
          subscription_ids: string[];
        };
        Insert: {
          profile_id: string;
          twitch_user_id: string;
          login: string;
          display_name: string;
          connected_at?: string;
          subscription_ids?: string[];
        };
        Update: {
          profile_id?: string;
          twitch_user_id?: string;
          login?: string;
          display_name?: string;
          connected_at?: string;
          subscription_ids?: string[];
        };
        Relationships: [
          {
            foreignKeyName: "twitch_connections_profile_id_fkey";
            columns: ["profile_id"];
            isOneToOne: true;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      polls: {
        Row: {
          id: string;
          author_id: string;
          question: string;
          details: string | null;
          multiple: boolean;
          allow_custom: boolean;
          anonymous: boolean;
          official: boolean;
          starts_at: string;
          ends_at: string;
          created_at: string;
        };
        Insert: never;
        Update: never;
        Relationships: [
          {
            foreignKeyName: "polls_author_id_fkey";
            columns: ["author_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      poll_options: {
        Row: { id: string; poll_id: string; label: string; position: number; custom: boolean };
        Insert: never;
        Update: never;
        Relationships: [
          {
            foreignKeyName: "poll_options_poll_id_fkey";
            columns: ["poll_id"];
            isOneToOne: false;
            referencedRelation: "polls";
            referencedColumns: ["id"];
          },
        ];
      };
      poll_votes: {
        Row: { poll_id: string; option_id: string; user_id: string; created_at: string };
        Insert: never;
        Update: never;
        Relationships: [
          {
            foreignKeyName: "poll_votes_poll_id_option_id_fkey";
            columns: ["poll_id", "option_id"];
            isOneToOne: false;
            referencedRelation: "poll_options";
            referencedColumns: ["poll_id", "id"];
          },
        ];
      };
      shared_content: {
        Row: {
          id: string;
          profile_id: string;
          url: string;
          platform: string;
          title: string;
          note: string | null;
          thumbnail_url: string | null;
          created_at: string;
        };
        Insert: {
          id?: string;
          profile_id: string;
          url: string;
          platform?: string;
          title: string;
          note?: string | null;
          thumbnail_url?: string | null;
          created_at?: string;
        };
        Update: {
          id?: string;
          profile_id?: string;
          url?: string;
          platform?: string;
          title?: string;
          note?: string | null;
          thumbnail_url?: string | null;
          created_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "shared_content_profile_id_fkey";
            columns: ["profile_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      stream_status: {
        Row: {
          profile_id: string;
          platform: string;
          title: string | null;
          game: string | null;
          viewers: number | null;
          thumbnail_url: string | null;
          started_at: string | null;
          updated_at: string;
        };
        Insert: {
          profile_id: string;
          platform: string;
          title?: string | null;
          game?: string | null;
          viewers?: number | null;
          thumbnail_url?: string | null;
          started_at?: string | null;
          updated_at?: string;
        };
        Update: {
          profile_id?: string;
          platform?: string;
          title?: string | null;
          game?: string | null;
          viewers?: number | null;
          thumbnail_url?: string | null;
          started_at?: string | null;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "stream_status_profile_id_fkey";
            columns: ["profile_id"];
            isOneToOne: true;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      push_subscriptions: {
        Row: {
          id: string;
          user_id: string;
          endpoint: string;
          p256dh: string;
          auth: string;
          created_at: string;
          last_success_at: string | null;
        };
        Insert: {
          id?: string;
          user_id: string;
          endpoint: string;
          p256dh: string;
          auth: string;
          created_at?: string;
          last_success_at?: string | null;
        };
        Update: {
          id?: string;
          user_id?: string;
          endpoint?: string;
          p256dh?: string;
          auth?: string;
          created_at?: string;
          last_success_at?: string | null;
        };
        Relationships: [];
      };
      push_sends: {
        Row: {
          id: string;
          streamer_id: string;
          sent_at: string;
          recipients: number;
          delivered: number | null;
          kind: string;
          content_id: string | null;
        };
        Insert: {
          id?: string;
          streamer_id: string;
          sent_at?: string;
          recipients?: number;
          delivered?: number | null;
          kind?: string;
          content_id?: string | null;
        };
        Update: {
          id?: string;
          streamer_id?: string;
          sent_at?: string;
          recipients?: number;
          delivered?: number | null;
        };
        Relationships: [];
      };
      premium_features: {
        Row: { feature: string; min_term_months: number };
        Insert: { feature: string; min_term_months: number };
        Update: { feature?: string; min_term_months?: number };
        Relationships: [];
      };
      premium_periods: {
        Row: {
          id: string;
          user_id: string;
          term_months: number;
          starts_at: string;
          ends_at: string;
          source: string;
          external_ref: string | null;
          created_at: string;
          granted_by: string | null;
        };
        Insert: {
          id?: string;
          user_id: string;
          term_months: number;
          starts_at?: string;
          ends_at: string;
          source: string;
          external_ref?: string | null;
          created_at?: string;
          granted_by?: string | null;
        };
        Update: {
          id?: string;
          user_id?: string;
          term_months?: number;
          starts_at?: string;
          ends_at?: string;
          source?: string;
          external_ref?: string | null;
          created_at?: string;
          granted_by?: string | null;
        };
        Relationships: [];
      };
    };
    Views: {
      [_ in never]: never;
    };
    Functions: {
      create_poll: {
        Args: {
          _question: string;
          _details: string;
          _options: string[];
          _multiple: boolean;
          _allow_custom: boolean;
          _anonymous: boolean;
          _starts_at: string | null;
          _ends_at: string;
        };
        Returns: string;
      };
      cast_poll_vote: {
        Args: { _poll_id: string; _option_ids: string[]; _custom: string | null };
        Returns: undefined;
      };
      end_poll: { Args: { _poll_id: string }; Returns: undefined };
      remove_poll_answer: { Args: { _option_id: string }; Returns: undefined };
      poll_voter_counts: {
        Args: { _poll_ids: string[] };
        Returns: { poll_id: string; voters: number }[];
      };
      poll_results: {
        Args: { _poll_ids: string[] };
        Returns: { option_id: string; votes: number }[];
      };
      poll_voters: {
        Args: { _poll_id: string };
        Returns: { option_id: string; username: string; display_name: string }[];
      };
      get_site_bot_stats: { Args: { p_days: number }; Returns: { bot: string; views: number }[] };
      get_site_stats: {
        Args: { p_days: number };
        Returns: { day: string; page_views: number; unique_visitors: number; bot_views: number }[];
      };
      record_page_view: {
        Args: { p_key: string; p_visitor_hash: string | null; p_bot?: string | null };
        Returns: undefined;
      };
      delete_my_account: { Args: never; Returns: undefined };
      has_entitlement: { Args: { _user_id: string; _feature: string }; Returns: boolean };
      save_push_subscription: {
        Args: { p_endpoint: string; p_p256dh: string; p_auth: string };
        Returns: undefined;
      };
      create_oauth_state: { Args: { p_provider: string }; Returns: string };
      twitch_connect: {
        Args: {
          p_key: string;
          p_profile_id: string;
          p_state: string;
          p_twitch_user_id: string;
          p_login: string;
          p_display_name: string;
        };
        Returns: undefined;
      };
      twitch_set_subscriptions: {
        Args: { p_key: string; p_profile_id: string; p_ids: string[] };
        Returns: undefined;
      };
      twitch_disconnect: { Args: { p_key: string; p_profile_id: string }; Returns: string[] };
      twitch_sync_streams: {
        Args: { p_key: string; p_streams: Json };
        Returns: { profile_id: string; stream_url: string }[];
      };
      twitch_refresh_due: { Args: { p_key: string }; Returns: string[] };
      claim_live_push_for: {
        Args: { p_key: string; p_streamer: string };
        Returns: { send_id: string; endpoint: string; p256dh: string; auth: string }[];
      };
      finish_live_push_for: {
        Args: {
          p_key: string;
          p_streamer: string;
          p_send_id: string;
          p_delivered: number;
          p_delivered_endpoints: string[];
          p_gone_endpoints: string[];
        };
        Returns: undefined;
      };
      admin_grant_plan: {
        Args: { _user_id: string; _term: number; _ends_at: string | null };
        Returns: string;
      };
      active_custom_css: { Args: { "": unknown }; Returns: string };
      admin_end_plan: { Args: { _period_id: string }; Returns: undefined };
      claim_content_push: {
        Args: { p_content_id: string };
        Returns: { send_id: string; endpoint: string; p256dh: string; auth: string }[];
      };
      claim_live_push: {
        Args: never;
        Returns: { send_id: string; endpoint: string; p256dh: string; auth: string }[];
      };
      finish_live_push: {
        Args: {
          p_send_id: string;
          p_delivered: number;
          p_delivered_endpoints: string[];
          p_gone_endpoints: string[];
        };
        Returns: undefined;
      };
      my_live_push_status: {
        Args: never;
        Returns: {
          may_send: boolean;
          sent_last_24h: number;
          daily_limit: number;
          reachable_devices: number;
          content_sent_last_24h: number;
          content_daily_limit: number;
        }[];
      };
      may_send_live_push: { Args: { _user_id: string }; Returns: boolean };
      my_entitlements: { Args: never; Returns: string[] };
      frame_gift_limit: {
        Args: { _streamer: string };
        Returns: { followers: number; gift_limit: number; given: number }[];
      };
      sync_my_frame_effects: { Args: never; Returns: number };
      my_frame_gifts: {
        Args: never;
        Returns: {
          grant_id: string;
          frame_id: string;
          username: string;
          display_name: string;
          avatar_url: string | null;
          role: Database["public"]["Enums"]["app_role"];
          is_live: boolean;
          given_at: string;
        }[];
      };
      my_frames: {
        Args: never;
        Returns: {
          grant_id: string;
          kind: string;
          effects: boolean;
          full_path: string;
          simple_path: string;
          spark_color: string;
          hole: number;
          from_username: string | null;
          from_display_name: string | null;
          received_at: string;
          seen: boolean;
          flag_path: string | null;
          effect: string;
          effect_choice: string | null;
          effect_color: string | null;
          legendary: boolean;
        }[];
      };
      my_titles: { Args: never; Returns: { forum_posts: number; blog_posts: number }[] };
      my_new_items: { Args: never; Returns: { titles: number; frames: number }[] };
      mark_my_items_seen: { Args: { _kind: string }; Returns: undefined };
      save_my_stream_links: { Args: { _links: Json }; Returns: undefined };
      my_restriction: {
        Args: never;
        Returns: { kind: string; expires_at: string | null; reason: string }[];
      };
      set_my_frame_effect: {
        Args: { _grant_id: string; _effect: string | null };
        Returns: undefined;
      };
      set_show_legend: { Args: { _show: boolean }; Returns: undefined };
      set_my_frame_effect_color: {
        Args: { _grant_id: string; _color: string | null };
        Returns: undefined;
      };
      admin_wear_frame: { Args: { _frame_id: string }; Returns: string };
      review_streamer_application: {
        Args: { _application_id: string; _approve: boolean };
        Returns: undefined;
      };
      send_message: { Args: { _recipient: string; _body: string }; Returns: string };
      mark_conversation_read: { Args: { _conversation_id: string }; Returns: undefined };
      my_unread_conversations: { Args: never; Returns: number };
      report_message: {
        Args: { _message_id: string; _reason: string; _details: string };
        Returns: string;
      };
      set_member_role: {
        Args: { _user_id: string; _role: Database["public"]["Enums"]["app_role"] };
        Returns: undefined;
      };
      my_tag_stats: { Args: never; Returns: { followers: number; notify_on: number }[] };
      my_tag_followers: {
        Args: never;
        Returns: {
          username: string;
          display_name: string;
          avatar_url: string | null;
          role: Database["public"]["Enums"]["app_role"];
          is_live: boolean;
          followed_at: string;
          shows_tag: boolean;
        }[];
      };
      record_profile_view: {
        Args: { p_key: string; p_username: string; p_visitor_hash: string };
        Returns: undefined;
      };
      get_profile_stats: {
        Args: { p_profile_id: string; p_days: number };
        Returns: { day: string; views: number; unique_visitors: number }[];
      };
      get_profile_stats_ranking: {
        Args: { p_days: number };
        Returns: {
          profile_id: string;
          username: string;
          display_name: string;
          views: number;
          unique_visitors: number;
        }[];
      };
      my_profile_stats: {
        Args: never;
        Returns: { day: string; views: number; unique_visitors: number }[];
      };
      has_role: {
        Args: {
          _role: Database["public"]["Enums"]["app_role"];
          _user_id: string;
        };
        Returns: boolean;
      };
      is_banned: { Args: { _user_id: string }; Returns: boolean };
      is_moderator: { Args: { _user_id: string }; Returns: boolean };
    };
    Enums: {
      app_role: "user" | "streamer" | "creator" | "moderator" | "admin";
    };
    CompositeTypes: {
      [_ in never]: never;
    };
  };
};

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">;

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">];

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R;
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] & DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R;
      }
      ? R
      : never
    : never;

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    keyof DefaultSchema["Tables"] | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I;
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I;
      }
      ? I
      : never
    : never;

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    keyof DefaultSchema["Tables"] | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U;
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U;
      }
      ? U
      : never
    : never;

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    keyof DefaultSchema["Enums"] | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never;

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    keyof DefaultSchema["CompositeTypes"] | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never;

export const Constants = {
  public: {
    Enums: {
      app_role: ["user", "streamer", "creator", "moderator", "admin"],
    },
  },
} as const;
