package com.genuinemuffinman.mealapp.data.local

import com.google.common.truth.Truth.assertThat
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.runBlocking
import org.junit.Before
import org.junit.Test

class MealPlanEntryDaoTest {
    private lateinit var db: MealAppDatabase
    private lateinit var dao: MealPlanEntryDao

    @Before
    fun setup() {
        db = Room.inMemoryDatabaseBuilder(
            androidx.test.core.app.ApplicationProvider.getApplicationContext(),
            MealAppDatabase::class.java
        ).build()
        dao = db.mealPlanEntryDao()
    }

    @Test
    fun observeForWeekReturnsEntries() = runBlocking {
        val weekId = db.mealPlanWeekDao().insert(MealPlanWeek(startDate = 1L))
        dao.insert(MealPlanEntry(weekId = weekId, day = 1, mealSlot = "breakfast", recipeId = null))
        dao.insert(MealPlanEntry(weekId = weekId, day = 1, mealSlot = "lunch", recipeId = null))
        val entries = dao.observeForWeek(weekId).first()
        assertThat(entries).hasSize(2)
    }

    @Test
    fun clearWeekDeletesOnlyThatWeek() = runBlocking {
        val week1 = db.mealPlanWeekDao().insert(MealPlanWeek(startDate = 1L))
        val week2 = db.mealPlanWeekDao().insert(MealPlanWeek(startDate = 2L))
        dao.insert(MealPlanEntry(weekId = week1, day = 1, mealSlot = "breakfast", recipeId = null))
        dao.insert(MealPlanEntry(weekId = week2, day = 1, mealSlot = "breakfast", recipeId = null))
        dao.clearWeek(week1)
        val remaining = dao.getForWeek(week2)
        assertThat(remaining).hasSize(1)
        assertThat(dao.getForWeek(week1)).isEmpty()
    }
}
